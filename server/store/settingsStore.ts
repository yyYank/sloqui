import { readJson, writeJson } from "./jsonFile";

export type Settings = {
  // slop dump で CLI を動かすときに足す環境変数。平文で data/settings.json に保存する
  dump: { env: Record<string, string> };
};

export const defaultSettings: Settings = { dump: { env: {} } };

// シェルの環境変数として使える名前だけを受け付ける
const namePattern = /^[A-Za-z_][A-Za-z0-9_]*$/;
// 平文で保存するので、秘密情報らしい名前は受け付けない
const secretLikePattern = /TOKEN|SECRET|KEY/i;
// 差し替えると CLI が見つからなくなったり、別の設定で動いたりする
const reservedNames = new Set(["PATH", "HOME"]);

// 画面から送られた設定を確かめる。1 つでも合わないものがあれば undefined
export function parseSettings(body: unknown): Settings | undefined {
  const env = (body as { dump?: { env?: unknown } } | null)?.dump?.env;
  if (typeof env !== "object" || env === null || Array.isArray(env)) {
    return undefined;
  }
  const entries = Object.entries(env);
  const valid = entries.every(
    ([name, value]) =>
      typeof value === "string" && namePattern.test(name) && !secretLikePattern.test(name) && !reservedNames.has(name),
  );
  return valid ? { dump: { env: Object.fromEntries(entries) as Record<string, string> } } : undefined;
}

// sloqui の設定を、サーバーを再起動しても覚えておく
export class JsonSettingsStore {
  constructor(private readonly file: string) {}

  // 保存がない・壊れているときは初期値にする
  async get(): Promise<Settings> {
    return parseSettings(await readJson(this.file)) ?? defaultSettings;
  }

  async set(settings: Settings): Promise<void> {
    await writeJson(this.file, settings);
  }
}
