import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { scanFolder } from "./scanFolder";

describe("scanFolder", () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "sloqui-scan-"));
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  // 下の階層までたどり、md と html だけを相対 path 順に、絶対 path・サイズ付きで返す
  it("md と html の meta を相対 path 順に返す", async () => {
    await mkdir(join(dir, "2026-12-02"));
    await writeFile(join(dir, "2026-12-02", "event.html"), "<p>a</p>");
    await writeFile(join(dir, "2026-12-02", "run.py"), "");
    await writeFile(join(dir, "plan.md"), "# 計画");
    await writeFile(join(dir, "data.csv"), "");

    const metas = await scanFolder(dir);

    expect(metas.map((m) => [m.relativePath, m.path, m.size])).toEqual([
      ["2026-12-02/event.html", join(dir, "2026-12-02", "event.html"), 8],
      ["plan.md", join(dir, "plan.md"), 8],
    ]);
    expect(metas[0]?.mtimeMs).toBeGreaterThan(0);
  });

  // 隠しフォルダや node_modules の中は、AI の出力ではないので読まない
  it("隠しフォルダと node_modules の中は除く", async () => {
    await mkdir(join(dir, ".git"));
    await writeFile(join(dir, ".git", "a.md"), "");
    await mkdir(join(dir, "node_modules"));
    await writeFile(join(dir, "node_modules", "README.md"), "");
    await writeFile(join(dir, "note.md"), "");

    expect((await scanFolder(dir)).map((m) => m.relativePath)).toEqual(["note.md"]);
  });
});
