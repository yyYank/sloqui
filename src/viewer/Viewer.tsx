import { type DragEvent, useState } from "react";
import { collectHtmlFiles, type EntryLike, type HtmlFile } from "./collectHtmlFiles";

export function Viewer() {
  const [files, setFiles] = useState<HtmlFile[]>([]);
  const [selected, setSelected] = useState<{ path: string; html: string } | null>(null);
  const [dragging, setDragging] = useState(false);

  async function handleDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    // dataTransfer の中身はイベントが終わると読めなくなるので、await より前に取り出す
    const entries = Array.from(e.dataTransfer.items)
      .map((item) => item.webkitGetAsEntry())
      .filter((entry) => entry !== null) as unknown as EntryLike[];
    const collected = await collectHtmlFiles(entries);
    setFiles(collected);
    setSelected(null);
    if (collected[0]) {
      await open(collected[0]);
    }
  }

  async function open(file: HtmlFile) {
    setSelected({ path: file.path, html: await file.file.text() });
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
        {files.length === 0 ? (
          <p className="hint">HTML の入ったフォルダをドロップしてください</p>
        ) : (
          <ul>
            {files.map((file) => (
              <li key={file.path}>
                <button
                  type="button"
                  className={file.path === selected?.path ? "active" : ""}
                  onClick={() => open(file)}
                >
                  {file.path}
                </button>
              </li>
            ))}
          </ul>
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
