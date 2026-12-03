import { FolderTree } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { type Doc, type DocMeta, loadDocs } from "../folder/loadDocs";
import { groupDocs } from "./groupDocs";

type FolderResponse = { folder: string | null; docs: DocMeta[] };

// 開いているフォルダの文書を語の重なりでまとめ、似た文書とそのフォルダの散らばりを見せる。
// 出すのは元の文書の path と、文書から拾った語だけにする
export function Analysis() {
  const [folder, setFolder] = useState<string | null>(null);
  const [docs, setDocs] = useState<Doc[] | null>(null);

  useEffect(() => {
    void fetch("/api/folder")
      .then((res) => res.json() as Promise<FolderResponse>)
      .then(async (body) => {
        setFolder(body.folder);
        setDocs(await loadDocs(body.docs));
      });
  }, []);

  const groups = useMemo(() => (docs ? groupDocs(docs.map((d) => ({ path: d.path, text: d.text }))) : []), [docs]);
  const grouped = groups.reduce((sum, g) => sum + g.paths.length, 0);

  return (
    <main className="analysis">
      <header>
        <span className="brand">
          <img src="/favicon.png" alt="" width={16} height={16} />
          sloqui
        </span>
        <h1>文書の分析</h1>
        <p className="hint">{folder ?? "フォルダが選ばれていません"}</p>
      </header>
      {docs === null ? (
        <p className="hint">読み込んでいます…</p>
      ) : (
        <>
          <p className="hint">
            {docs.length} 件のうち {grouped} 件が {groups.length} つのグループにまとまりました
          </p>
          <ul className="groups">
            {groups.map((group) => (
              <li key={group.paths[0]}>
                <div className="terms">
                  {group.terms.map((term) => (
                    <span key={term} className="term">
                      {term}
                    </span>
                  ))}
                </div>
                <p className="group-meta">
                  {group.paths.length} 件
                  {group.folders.length > 1 && (
                    <span className="scattered">
                      <FolderTree size={14} />
                      {group.folders.length} つのフォルダに散らばっています
                    </span>
                  )}
                </p>
                <ul className="group-paths">
                  {group.paths.map((path) => (
                    <li key={path}>
                      <a href={`/?path=${encodeURIComponent(path)}`} target="_blank" rel="noopener">
                        {path}
                      </a>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}
