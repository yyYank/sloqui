import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

// 最後に開いたフォルダを、サーバーを再起動しても覚えておく
export class JsonFolderStore {
  constructor(private readonly file: string) {}

  async get(): Promise<string | null> {
    try {
      const { folder } = JSON.parse(await readFile(this.file, "utf8")) as { folder?: unknown };
      return typeof folder === "string" ? folder : null;
    } catch {
      return null;
    }
  }

  // 一時ファイルに書き切ってから rename で置き換える。書き込みの途中を読むと壊れた JSON になるため
  async set(folder: string): Promise<void> {
    await mkdir(dirname(this.file), { recursive: true });
    const tmp = `${this.file}.${process.pid}.tmp`;
    await writeFile(tmp, JSON.stringify({ folder }));
    await rename(tmp, this.file);
  }
}
