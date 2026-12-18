import { ChartNetwork, Settings } from "lucide-react";
import { type KeyboardEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FolderInput } from "../folder/FolderInput";
import { type Doc, type DocMeta, loadDocs } from "../folder/loadDocs";
import { type Comment, CommentPanel, type PickedLine } from "../prompt/CommentPanel";
import { commentsFor } from "../prompt/commentsFor";
import { fromSaved, type SavedComment, toSaved } from "../prompt/savedComments";
import { CopyButton } from "../clipboard/CopyButton";
import { moveSelection } from "../dump/moveSelection";
import { SlopDump } from "../dump/SlopDump";
import { initialPath } from "./initialPath";
import { initialQuery, viewerUrl } from "./viewerUrl";
import { Panes } from "./Panes";
import { Preview } from "./Preview";
import { searchDocs } from "../search/searchDocs";
import { buildAskPrompt } from "../slopper/askPrompt";
import { SlopperPicker } from "../slopper/SlopperPicker";

type FolderResponse = { folder: string | null; docs: DocMeta[]; error?: string };

// 1 ファイルに出すヒット行の上限。多すぎると一覧が読めなくなる
const MAX_HITS_SHOWN = 5;

export function Viewer() {
  const [folder, setFolder] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [docs, setDocs] = useState<Doc[]>([]);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  // 読み込み直しても、URL に残した検索の条件で表示する
  const [pathQuery, setPathQuery] = useState(() => initialQuery(location.search).pathQuery);
  const [keyword, setKeyword] = useState(() => initialQuery(location.search).keyword);
  const [picked, setPicked] = useState<PickedLine | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const nextCommentId = useRef(1);
  // 保存してあるコメントを読み込むまでは、保存しない。空のまま保存して消してしまわないようにする
  const commentsLoaded = useRef(false);
  const fileList = useRef<HTMLUListElement>(null);

  const results = useMemo(() => searchDocs(docs, { path: pathQuery, keyword }), [docs, pathQuery, keyword]);
  const selected = docs.find((doc) => doc.path === selectedPath);

  const shownComments = useMemo(
    () => commentsFor(comments, selected?.absolutePath),
    [comments, selected?.absolutePath],
  );
  const highlights = useMemo(
    () => shownComments.map(({ line, endLine, text }) => ({ line, endLine, text })),
    [shownComments],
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

  async function show(res: Response): Promise<Doc[]> {
    const body: FolderResponse = await res.json();
    if (!res.ok) {
      setError(body.error ?? "フォルダを読めませんでした");
      return [];
    }
    setError(null);
    setFolder(body.folder);
    const loaded = await loadDocs(body.docs);
    setDocs(loaded);
    const paths = loaded.map((doc) => doc.path);
    setSelectedPath((current) => initialPath(location.search, paths, current));
    const saved: { comments: SavedComment[] } = await (await fetch("/api/comments")).json();
    setComments(saved.comments.map(fromSaved));
    nextCommentId.current = Math.max(0, ...saved.comments.map((c) => c.id)) + 1;
    commentsLoaded.current = true;
    return loaded;
  }

  // 選んでいる文書と検索の条件を URL に残し、読み込み直しても同じ表示に戻す。
  // 一覧を読み込む前に URL を書き換えると ?path= が消えるので、読み込んでから残す
  useEffect(() => {
    if (docs.length > 0) {
      history.replaceState(null, "", viewerUrl(location.pathname, { path: selectedPath, pathQuery, keyword }));
    }
  }, [docs.length, selectedPath, pathQuery, keyword]);

  // 画面を読み込み直しても、前に選んだフォルダを開く
  useEffect(() => {
    void fetch("/api/folder").then(show);
  }, []);

  // コメントや Slopper の返事が変わるたびに保存し、読み込み直しても残るようにする
  useEffect(() => {
    if (!commentsLoaded.current) {
      return;
    }
    void fetch("/api/comments", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ comments: comments.map(toSaved) }),
    });
  }, [comments]);

  function openFolder(path: string) {
    // 別のフォルダのコメントを読み込むまでは、保存を止める。開けなかったときはフォルダが替わらないので元に戻す
    const wasLoaded = commentsLoaded.current;
    commentsLoaded.current = false;
    void fetch("/api/folder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path }),
    }).then((res) => {
      if (!res.ok) {
        commentsLoaded.current = wasLoaded;
      }
      return show(res);
    });
  }

  // 一覧か絞り込みの欄にいるとき、上下のキーで前後のファイルを選ぶ
  function moveByKey(e: KeyboardEvent<HTMLDivElement>) {
    const next = moveSelection(
      results.findIndex((r) => r.path === selectedPath),
      results.length,
      e.key,
    );
    const result = next === null ? undefined : results[next];
    if (next === null || !result) {
      return;
    }
    e.preventDefault();
    setSelectedPath(result.path);
    const button = fileList.current?.children[next]?.querySelector("button");
    button?.scrollIntoView({ block: "nearest" });
    // 一覧の中を移っているときは、選んだ行に focus も移す。絞り込みの欄では打ち続けられるよう動かさない
    if (fileList.current?.contains(document.activeElement)) {
      button?.focus();
    }
  }

  // できた slop dump は一覧に出ていないので、読み直してから選ぶ（選んだ文書は URL にも残る）
  async function showDumped(path: string) {
    const loaded = await show(await fetch("/api/folder"));
    const dumped = loaded.find((doc) => doc.absolutePath === path);
    if (dumped) {
      setSelectedPath(dumped.path);
    }
  }

  return (
    <Panes
      left={
        <nav className="file-list">
          <FolderInput folder={folder} onSubmit={openFolder} />
          <SlopDump folder={folder} onDumped={showDumped} />
          <a className="analysis-link" href="/config" target="_blank" rel="noopener">
            <Settings size={14} />
            設定
          </a>
          {docs.length > 0 && (
            <a className="analysis-link" href="/analysis" target="_blank" rel="noopener">
              <ChartNetwork size={14} />
              似た文書をまとめて見る
            </a>
          )}
          {error && <p className="error">{error}</p>}
          {docs.length === 0 ? (
            <p className="hint">HTML や Markdown の入ったフォルダの path を入れて Enter を押してください</p>
          ) : (
            <div onKeyDown={moveByKey}>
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
              <ul ref={fileList}>
                {results.map((result) => (
                  <li key={result.path}>
                    <div className="file-row">
                      <button
                        type="button"
                        className={result.path === selectedPath ? "active" : ""}
                        onClick={() => setSelectedPath(result.path)}
                      >
                        {result.path}
                        {result.hits.length > 0 && <span className="hit-count">{result.hits.length}</span>}
                      </button>
                      {/* 手元のエディタやエージェントに渡せるよう、選んでいる文書のフルパスをコピーできるようにする */}
                      {result.path === selectedPath && selected && (
                        <CopyButton text={selected.absolutePath} title="フルパスをコピー" />
                      )}
                    </div>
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
            </div>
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
            comments={shownComments}
            onAdd={addComment}
            onCancel={() => setPicked(null)}
            onRemove={(id) => setComments((current) => current.filter((c) => c.id !== id))}
            onClear={() => setComments((current) => current.filter((c) => c.absolutePath !== selected?.absolutePath))}
            onAsk={askSlopper}
          />
        </div>
      }
    />
  );
}
