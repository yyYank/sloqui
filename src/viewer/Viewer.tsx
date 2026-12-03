import { type DragEvent, useMemo, useState } from "react";
import { collectDocFiles, type EntryLike } from "./collectDocFiles";
import { htmlToText } from "./htmlToText";
import { markdownToHtml } from "./markdownToHtml";
import { searchDocs } from "./searchDocs";

type Doc = {
  path: string;
  html: string;
  text: string;
};

// 1 ファイルに出すヒット行の上限。多すぎると一覧が読めなくなる
const MAX_HITS_SHOWN = 5;

export function Viewer() {
  const [docs, setDocs] = useState<Doc[]>([]);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [pathQuery, setPathQuery] = useState("");
  const [keyword, setKeyword] = useState("");

  const results = useMemo(() => searchDocs(docs, { path: pathQuery, keyword }), [docs, pathQuery, keyword]);
  const selected = docs.find((doc) => doc.path === selectedPath);

  async function handleDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    // dataTransfer の中身はイベントが終わると読めなくなるので、await より前に取り出す
    const entries = Array.from(e.dataTransfer.items)
      .map((item) => item.webkitGetAsEntry())
      .filter((entry) => entry !== null) as unknown as EntryLike[];
    const files = await collectDocFiles(entries);
    // キーワード検索ですぐ絞り込めるよう、ドロップした時点で全ファイルを読んでおく
    const loaded = await Promise.all(
      files.map(async (file) => {
        const source = await file.file.text();
        // Markdown も HTML にして、HTML と同じ iframe・同じ検索で扱う
        const html = /\.md$/i.test(file.path) ? markdownToHtml(source) : source;
        return { path: file.path, html, text: htmlToText(html) };
      }),
    );
    setDocs(loaded);
    setSelectedPath(loaded[0]?.path ?? null);
  }

  return (
    <div
      className={`viewer${dragging ? " dragging" : ""}`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
    >
      <nav className="file-list">
        {docs.length === 0 ? (
          <p className="hint">HTML や Markdown の入ったフォルダをドロップしてください</p>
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
      {selected ? (
        // AI が書いた HTML は信用しない。allow-same-origin を付けないので、中のスクリプトは sloqui の画面や API に触れない
        <iframe className="preview" title={selected.path} sandbox="allow-scripts" srcDoc={selected.html} />
      ) : (
        <div className="preview empty" />
      )}
    </div>
  );
}
