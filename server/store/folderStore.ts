import { readJson, writeJson } from "./jsonFile";

// 最後に開いたフォルダを、サーバーを再起動しても覚えておく
export class JsonFolderStore {
  constructor(private readonly file: string) {}

  async get(): Promise<string | null> {
    const saved = (await readJson(this.file)) as { folder?: unknown } | undefined;
    return typeof saved?.folder === "string" ? saved.folder : null;
  }

  async set(folder: string): Promise<void> {
    await writeJson(this.file, { folder });
  }
}
