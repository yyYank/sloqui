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
