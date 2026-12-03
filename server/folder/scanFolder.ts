import { readdir, stat } from "node:fs/promises";
import { join, relative } from "node:path";

export type DocMeta = {
  path: string;
  relativePath: string;
  size: number;
  mtimeMs: number;
};

// AI の出力ではないフォルダ。中まで読むと遅くなるだけなので入らない
const SKIP_DIRS = new Set(["node_modules"]);

// フォルダの下にある md と html の meta を集める。中身は読まない
export async function scanFolder(dir: string): Promise<DocMeta[]> {
  const metas: DocMeta[] = [];

  async function walk(current: string) {
    for (const entry of await readdir(current, { withFileTypes: true })) {
      if (entry.name.startsWith(".")) {
        continue;
      }
      const path = join(current, entry.name);
      if (entry.isDirectory()) {
        if (!SKIP_DIRS.has(entry.name)) {
          await walk(path);
        }
        continue;
      }
      if (entry.isFile() && /\.(html?|md)$/i.test(entry.name)) {
        const { size, mtimeMs } = await stat(path);
        metas.push({ path, relativePath: relative(dir, path), size, mtimeMs });
      }
    }
  }

  await walk(dir);
  return metas.sort((a, b) => a.relativePath.localeCompare(b.relativePath));
}
