// 読み込んだ一覧の中から、最初に表示する文書を選ぶ。
// URL の ?path=（分析ページから開いたとき）→ 今選んでいる文書 → 先頭の文書の順に、一覧にあるものを取る
export function initialPath(search: string, paths: string[], current: string | null): string | null {
  const requested = new URLSearchParams(search).get("path");
  return [requested, current].find((path) => path !== null && paths.includes(path)) ?? paths[0] ?? null;
}
