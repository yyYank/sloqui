export type ViewerState = { path: string | null; pathQuery: string; keyword: string };

// 選んでいる文書と検索の条件を URL に残す。読み込み直すと同じ表示に戻せる
export function viewerUrl(pathname: string, state: ViewerState): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(state)) {
    if (value) {
      params.set(key, value);
    }
  }
  const query = params.toString();
  return query ? `${pathname}?${query}` : pathname;
}

// 読み込み直したときに、URL に残した検索の条件を入力欄に戻す
export function initialQuery(search: string): { pathQuery: string; keyword: string } {
  const params = new URLSearchParams(search);
  return { pathQuery: params.get("pathQuery") ?? "", keyword: params.get("keyword") ?? "" };
}
