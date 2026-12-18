export type Segment = { text: string; hit: boolean };

// 絞り込みの語に当たる所を、目立たせる部分として分ける。大文字・小文字は区別しない。
// HTML にはせず文字のまま分けるので、AI の出力に HTML が入っていても文字として出せる
export function highlight(text: string, word: string): Segment[] {
  const needle = word.trim().toLowerCase();
  if (!needle) {
    return [{ text, hit: false }];
  }
  const haystack = text.toLowerCase();
  const segments: Segment[] = [];
  let from = 0;
  for (let at = haystack.indexOf(needle); at !== -1; at = haystack.indexOf(needle, from)) {
    if (at > from) {
      segments.push({ text: text.slice(from, at), hit: false });
    }
    segments.push({ text: text.slice(at, at + needle.length), hit: true });
    from = at + needle.length;
  }
  if (from < text.length) {
    segments.push({ text: text.slice(from), hit: false });
  }
  return segments;
}

// 消毒済みの HTML の、文字の部分だけで語を <mark> で囲む。属性やタグの名前には触れない
export function highlightHtml(html: string, word: string): string {
  if (!word.trim()) {
    return html;
  }
  const template = document.createElement("template");
  template.innerHTML = html;
  const walker = document.createTreeWalker(template.content, NodeFilter.SHOW_TEXT);
  const textNodes: Text[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    textNodes.push(node as Text);
  }
  for (const node of textNodes) {
    const segments = highlight(node.data, word);
    if (!segments.some((s) => s.hit)) {
      continue;
    }
    const parts = segments.map((s) => {
      if (!s.hit) {
        return document.createTextNode(s.text);
      }
      const mark = document.createElement("mark");
      mark.textContent = s.text;
      return mark;
    });
    node.replaceWith(...parts);
  }
  return template.innerHTML;
}
