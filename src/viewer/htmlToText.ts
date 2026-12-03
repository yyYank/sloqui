// 前後で行が変わる要素。これ以外（b・span・a など）は前後の文字とつなげる
const BLOCK_TAGS = new Set([
  "ADDRESS",
  "ARTICLE",
  "ASIDE",
  "BLOCKQUOTE",
  "BR",
  "CAPTION",
  "DD",
  "DETAILS",
  "DIV",
  "DL",
  "DT",
  "FIGCAPTION",
  "FIGURE",
  "FOOTER",
  "H1",
  "H2",
  "H3",
  "H4",
  "H5",
  "H6",
  "HEADER",
  "HR",
  "LI",
  "MAIN",
  "NAV",
  "OL",
  "P",
  "PRE",
  "SECTION",
  "SUMMARY",
  "TABLE",
  "TD",
  "TH",
  "TR",
  "UL",
]);

const HIDDEN_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE"]);

// 画面に見える文字だけを、ブロックごとの行にして返す。キーワード検索の対象にする
export function htmlToText(html: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");
  let out = "";

  function walk(node: Node, inPre: boolean) {
    if (node.nodeType === Node.TEXT_NODE) {
      // pre の中は改行に意味があるので、そのまま残す
      out += inPre ? node.textContent : (node.textContent ?? "").replace(/\s+/g, " ");
      return;
    }
    if (!(node instanceof Element) || HIDDEN_TAGS.has(node.tagName)) {
      return;
    }
    const block = BLOCK_TAGS.has(node.tagName);
    if (block) {
      out += "\n";
    }
    for (const child of node.childNodes) {
      walk(child, inPre || node.tagName === "PRE");
    }
    if (block) {
      out += "\n";
    }
  }

  walk(doc.body, false);

  return out
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "")
    .join("\n");
}
