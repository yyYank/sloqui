import { Marp } from "@marp-team/marp-core";
import { splitLongSections, withMarpDirective } from "./marpSections";

const FRONT_MATTER = /^---\r?\n([\s\S]*?)\r?\n---(\r?\n|$)/;

// スライドを縦に並べ、1 枚ずつ影を付けて区切りを分かりやすくする
const LIST_STYLE = `
body { margin: 0; padding: 16px; background: #e7e5e4; }
@media (prefers-color-scheme: dark) { body { background: #1c1917; } }
svg[data-marpit-svg] {
  display: block;
  width: 100%;
  max-width: 1280px;
  height: auto;
  margin: 0 auto 16px;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.25);
}
`;

// front matter に marp: true がある md は、最初からスライドで開く
export function isMarp(markdown: string): boolean {
  const frontMatter = markdown.match(FRONT_MATTER)?.[1] ?? "";
  return /^marp\s*:\s*true\s*$/m.test(frontMatter);
}

// md を、iframe にそのまま渡せるスライドの HTML 文書にする。
// marp: true がない md も、見出しで分けて 1 枚に入りきらない節は続きのスライドにする
export function markdownToSlides(markdown: string): string {
  const { html, css } = new Marp().render(withMarpDirective(splitLongSections(markdown)));
  return `<!doctype html><html><head><meta charset="utf-8"><style>${css}${LIST_STYLE}</style></head><body>${html}</body></html>`;
}
