import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DUMP_PROMPT, dumpDocument, dumpFileName, dumpFilePrompt, saveDump } from "./slopDump";

const at = new Date(2026, 11, 18, 9, 5);

describe("slopDump", () => {
  // 指示文は、ファイルを編集せず引き継ぎの本文だけを返すよう頼む
  it("指示文は、編集せず本文だけを返すよう頼む", () => {
    expect(DUMP_PROMPT).toContain("ファイルは編集せず、Markdown の本文だけを返してください");
    expect(DUMP_PROMPT).toContain("決まっていないこと");
  });

  // ファイルに書いてもらう指示は、書く先の path と見出しを伝え、ほかのファイルは触らないよう頼む
  it("ファイルに書いてもらう指示は、書く先と見出しを伝える", () => {
    const prompt = dumpFilePrompt("/work/slop-dump.md");

    expect(prompt).toContain("/work/slop-dump.md");
    expect(prompt).toContain("ほかのファイルは作ったり編集したりしないでください");
    expect(prompt).toContain("決まっていないこと");
  });

  // ファイル名は、エージェント・セッション ID の先頭 8 文字・作った日時から作る
  it("ファイル名に、エージェント・セッション ID の先頭・日時を入れる", () => {
    expect(dumpFileName("claude", "490ac36a-2943-43ab", at)).toBe("slop-dump-claude-490ac36a-20261218-0905.md");
  });

  // 先頭に、元のセッションをたどれる 1 行をサーバーが付ける
  it("先頭に、元のセッション・cwd・日時の 1 行を付ける", () => {
    expect(dumpDocument({ agent: "codex", sessionId: "c1", cwd: "/repo" }, at, "# 引き継ぎ\n")).toBe(
      "> slop dump：codex のセッション c1（cwd: /repo）から 2026-12-18 09:05 に作成\n\n# 引き継ぎ\n",
    );
  });

  describe("saveDump", () => {
    let dir: string;

    beforeEach(async () => {
      dir = await mkdtemp(join(tmpdir(), "sloqui-dump-"));
    });

    afterEach(async () => {
      await rm(dir, { recursive: true, force: true });
    });

    // 新しいファイルとして書く
    it("新しいファイルに書く", async () => {
      expect(await saveDump(join(dir, "a.md"), "本文")).toBe(true);
      expect(await readFile(join(dir, "a.md"), "utf8")).toBe("本文");
    });

    // 同じ名前のファイルがあれば上書きしない
    it("同じ名前があれば上書きせず false を返す", async () => {
      await writeFile(join(dir, "a.md"), "前からある");

      expect(await saveDump(join(dir, "a.md"), "本文")).toBe(false);
      expect(await readFile(join(dir, "a.md"), "utf8")).toBe("前からある");
    });
  });
});
