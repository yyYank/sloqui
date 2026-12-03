import DOMPurify from "dompurify";
import { marked } from "marked";

// iframe の中から sloqui の画面を離れないよう、リンクは新しいタブで開く
DOMPurify.addHook("afterSanitizeAttributes", (node) => {
  if (node.tagName === "A") {
    node.setAttribute("target", "_blank");
    node.setAttribute("rel", "noopener noreferrer");
  }
});

const STYLE = `
:root { color-scheme: light dark; --fg: #1c1917; --bg: #fafaf9; --line: #e7e5e4; --code: #f5f5f4; }
@media (prefers-color-scheme: dark) {
  :root { --fg: #f5f5f4; --bg: #1c1917; --line: #44403c; --code: #3a3532; }
}
body { margin: 0; background: var(--bg); color: var(--fg);
  font: 15px/1.7 -apple-system, "Hiragino Sans", "Noto Sans JP", sans-serif; }
main { max-width: 860px; margin: 0 auto; padding: 32px 16px 64px; }
pre, code { background: var(--code); border-radius: 4px; font-size: 13px; }
pre { padding: 12px; overflow-x: auto; }
code { padding: 1px 4px; }
pre code { padding: 0; }
table { border-collapse: collapse; }
th, td { border: 1px solid var(--line); padding: 4px 10px; }
blockquote { margin: 0; padding-left: 12px; border-left: 4px solid var(--line); }
img { max-width: 100%; }
`;

// AI が書いた Markdown は外から来た文章なので、HTML にしたら必ず消毒してから iframe に渡す
export function markdownToHtml(markdown: string): string {
  const body = DOMPurify.sanitize(marked.parse(markdown, { async: false }));
  return `<!doctype html><html><head><meta charset="utf-8"><style>${STYLE}</style></head><body><main>${body}</main></body></html>`;
}
