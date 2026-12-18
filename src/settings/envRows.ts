export type EnvRow = { name: string; value: string };

// 保存してある環境変数を、画面で編集する行にする
export function toRows(env: Record<string, string>): EnvRow[] {
  return Object.entries(env).map(([name, value]) => ({ name, value }));
}

// 画面の行を、保存する環境変数にする。名前が空の行（入れかけ・消しかけ）は除く
export function toEnv(rows: EnvRow[]): Record<string, string> {
  return Object.fromEntries(rows.map((row) => [row.name.trim(), row.value] as const).filter(([name]) => name !== ""));
}
