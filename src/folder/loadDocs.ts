import { markdownToHtml } from "../markdown/markdownToHtml";
import { htmlToText } from "../search/htmlToText";

export type DocMeta = {
  path: string;
  relativePath: string;
};

export type Doc = {
  // 一覧と検索で使う、フォルダからの相対 path
  path: string;
  // プロンプトで AI に場所を伝えるための絶対 path
  absolutePath: string;
  source: string;
  html: string;
  text: string;
};

// キーワード検索ですぐ絞り込めるよう、フォルダを選んだ時点で全ファイルを読んでおく
export async function loadDocs(metas: DocMeta[]): Promise<Doc[]> {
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
