import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FolderInput } from "../folder/FolderInput";
import { htmlToText } from "../search/htmlToText";
import { markdownToHtml } from "../markdown/markdownToHtml";
import { type Comment, CommentPanel, type PickedLine } from "../prompt/CommentPanel";
import { Panes } from "./Panes";
import { Preview } from "./Preview";
import { searchDocs } from "../search/searchDocs";
import { buildAskPrompt } from "../slopper/askPrompt";
import { SlopperPicker } from "../slopper/SlopperPicker";

type DocMeta = {
  path: string;
  relativePath: string;
};

type Doc = {
  // 一覧と検索で使う、フォルダからの相対 path
  path: string;
  // プロンプトで AI に場所を伝えるための絶対 path
  absolutePath: string;
  source: string;
  html: string;
  text: string;
};

type FolderResponse = { folder: string | null; docs: DocMeta[]; error?: string };

// 1 ファイルに出すヒット行の上限。多すぎると一覧が読めなくなる
const MAX_HITS_SHOWN = 5;

// キーワード検索ですぐ絞り込めるよう、フォルダを選んだ時点で全ファイルを読んでおく
async function loadDocs(metas: DocMeta[]): Promise<Doc[]> {
  return Promise.all(
    metas.map(async (meta) => {
      const res = await fetch(`/api/file?path=${encodeURIComponent(meta.path)}`);
      const source = await res.text();
      // Markdown も HTML にして、HTML と同じ iframe・同じ検索で扱う
      const html = /\.md$/i.test(meta.path) ? markdownToHtml(source) : source;
      return { path: meta.relativePath, absolutePath: meta.path, source, html, text: htmlToText(html) };
    }),
  );
}

export function Viewer() {
  const [folder, setFolder] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [docs, setDocs] = useState<Doc[]>([]);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [pathQuery, setPathQuery] = useState("");
  const [keyword, setKeyword] = useState("");
  const [picked, setPicked] = useState<PickedLine | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const nextCommentId = useRef(1);

  const results = useMemo(() => searchDocs(docs, { path: pathQuery, keyword }), [docs, pathQuery, keyword]);
  const selected = docs.find((doc) => doc.path === selectedPath);

  const highlights = useMemo(
    () =>
      comments
        .filter((c) => c.absolutePath === selected?.absolutePath)
        .map(({ line, endLine, text }) => ({ line, endLine, text })),
    [comments, selected?.absolutePath],
  );

  const pick = useCallback(
    (line: Omit<PickedLine, "path" | "absolutePath">) => {
      if (selected) {
        setPicked({ ...line, path: selected.path, absolutePath: selected.absolutePath });
      }
    },
    [selected],
  );

  function addComment(body: string) {
    if (!picked) {
      return;
    }
    const comment = { ...picked, id: nextCommentId.current++, body, thread: { messages: [], pending: false } };
    setComments((current) => [...current, comment]);
    setPicked(null);
  }

  function updateThread(id: number, update: (thread: Comment["thread"]) => Comment["thread"]) {
    setComments((current) => current.map((c) => (c.id === id ? { ...c, thread: update(c.thread) } : c)));
  }

  // 最初はコメントを path:行番号 と今の中身の引用付きで送り、続きはそのまま送る（相手のセッションが前の話を覚えている）
  async function askSlopper(id: number, followUp?: string) {
    const comment = comments.find((c) => c.id === id);
    if (!comment) {
      return;
    }
    const prompt =
      followUp ??
      buildAskPrompt(
        { path: comment.absolutePath, line: comment.line, endLine: comment.endLine, body: comment.body },
        docs.find((d) => d.absolutePath === comment.absolutePath)?.source ?? "",
      );
    updateThread(id, (t) => ({
      messages: [...t.messages, { from: "you", text: followUp ?? comment.body }],
      pending: true,
    }));
    const res = await fetch("/api/slopper/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path: comment.absolutePath, prompt }),
    }).catch(() => null);
    const body: { reply?: string; error?: string } = res ? await res.json() : { error: "サーバーにつながりません" };
    updateThread(id, (t) =>
      body.reply === undefined
        ? { ...t, pending: false, error: body.error ?? "返事をもらえませんでした" }
        : { messages: [...t.messages, { from: "slopper", text: body.reply }], pending: false },
    );
  }

  async function show(res: Response) {
    const body: FolderResponse = await res.json();
    if (!res.ok) {
      setError(body.error ?? "フォルダを読めませんでした");
      return;
    }
    setError(null);
    setFolder(body.folder);
    const loaded = await loadDocs(body.docs);
    setDocs(loaded);
    setSelectedPath((current) => (loaded.some((doc) => doc.path === current) ? current : (loaded[0]?.path ?? null)));
  }

  // 画面を読み込み直しても、前に選んだフォルダを開く
  useEffect(() => {
    void fetch("/api/folder").then(show);
  }, []);

  function openFolder(path: string) {
    void fetch("/api/folder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path }),
    }).then(show);
  }

  return (
    <Panes
      left={
        <nav className="file-list">
          <FolderInput folder={folder} onSubmit={openFolder} />
          {error && <p className="error">{error}</p>}
          {docs.length === 0 ? (
            <p className="hint">HTML や Markdown の入ったフォルダの path を入れて Enter を押してください</p>
          ) : (
            <>
              <div className="search">
                <input
                  type="search"
                  placeholder="path で絞り込む"
                  value={pathQuery}
                  onChange={(e) => setPathQuery(e.target.value)}
                />
                <input
                  type="search"
                  placeholder="キーワードで検索"
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                />
                <p className="hint">
                  {results.length} / {docs.length} 件
                </p>
              </div>
              <ul>
                {results.map((result) => (
                  <li key={result.path}>
                    <button
                      type="button"
                      className={result.path === selectedPath ? "active" : ""}
                      onClick={() => setSelectedPath(result.path)}
                    >
                      {result.path}
                      {result.hits.length > 0 && <span className="hit-count">{result.hits.length}</span>}
                    </button>
                    {result.hits.length > 0 && (
                      <ul className="hits">
                        {result.hits.slice(0, MAX_HITS_SHOWN).map((hit) => (
                          <li key={hit.lineNumber}>
                            <span className="line-number">{hit.lineNumber}</span>
                            {hit.line}
                          </li>
                        ))}
                        {result.hits.length > MAX_HITS_SHOWN && (
                          <li className="hint">ほか {result.hits.length - MAX_HITS_SHOWN} 行</li>
                        )}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}
        </nav>
      }
      center={
        selected ? (
          // ファイルを替えたら、通常／スライドの選択も最初からにする
          <Preview
            key={selected.path}
            path={selected.path}
            source={selected.source}
            html={selected.html}
            onPick={pick}
            highlights={highlights}
          />
        ) : (
          <div className="preview empty" />
        )
      }
      right={
        <div className="side-panel">
          {selected && <SlopperPicker key={selected.absolutePath} path={selected.absolutePath} />}
          <CommentPanel
            picked={picked}
            comments={comments}
            onAdd={addComment}
            onCancel={() => setPicked(null)}
            onRemove={(id) => setComments((current) => current.filter((c) => c.id !== id))}
            onClear={() => setComments([])}
            onAsk={askSlopper}
          />
        </div>
      }
    />
  );
}
