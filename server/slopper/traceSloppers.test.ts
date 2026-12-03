import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { traceSloppers, type SlopperRoots } from "./traceSloppers";

const jsonl = (lines: unknown[]) => `${lines.map((l) => JSON.stringify(l)).join("\n")}\n`;

// Claude Code の記録：1 行 1 件。各行に sessionId と cwd がある
function claudeLog(sessionId: string, cwd: string, events: { timestamp: string; content: unknown[] }[]) {
  return jsonl(
    events.map((e) => ({ type: "assistant", sessionId, cwd, timestamp: e.timestamp, message: { content: e.content } })),
  );
}

// Codex の記録：最初の session_meta に id と cwd がある
function codexLog(id: string, cwd: string, events: { timestamp: string; payload: unknown }[]) {
  return jsonl([
    { timestamp: "2026-12-01T00:00:00.000Z", type: "session_meta", payload: { id, cwd } },
    ...events.map((e) => ({ timestamp: e.timestamp, type: "response_item", payload: e.payload })),
  ]);
}

describe("traceSloppers", () => {
  let roots: SlopperRoots;
  let base: string;

  beforeEach(async () => {
    base = await mkdtemp(join(tmpdir(), "sloqui-sessions-"));
    roots = { claude: join(base, "claude"), codex: join(base, "codex") };
    await mkdir(join(roots.claude, "-work-app"), { recursive: true });
    await mkdir(join(roots.codex, "2026", "12", "02"), { recursive: true });
  });

  afterEach(async () => {
    await rm(base, { recursive: true, force: true });
  });

  // Write でそのファイルを書いた Claude Code のセッションを見つける
  it("Claude Code でファイルを書いたセッションを返す", async () => {
    await writeFile(
      join(roots.claude, "-work-app", "s1.jsonl"),
      claudeLog("s1", "/work/app", [
        { timestamp: "2026-12-02T05:00:00.000Z", content: [{ type: "text", text: "始めます" }] },
        {
          timestamp: "2026-12-02T05:10:00.000Z",
          content: [
            { type: "tool_use", name: "Write", input: { file_path: "/Users/me/Desktop/plan.html", content: "x" } },
          ],
        },
      ]),
    );

    expect(await traceSloppers("plan.html", roots)).toEqual([
      { agent: "claude", sessionId: "s1", cwd: "/work/app", lastMentionedAt: "2026-12-02T05:10:00.000Z", wrote: true },
    ]);
  });

  // Codex は apply_patch の Add File / Update File で書いたかを見分ける
  it("Codex でファイルを書いたセッションを返す", async () => {
    await writeFile(
      join(roots.codex, "2026", "12", "02", "rollout-x-c1.jsonl"),
      codexLog("c1", "/work/app", [
        {
          timestamp: "2026-12-02T06:00:00.000Z",
          payload: {
            type: "custom_tool_call",
            name: "apply_patch",
            input: "*** Begin Patch\n*** Add File: docs/plan.html\n+<p></p>",
          },
        },
      ]),
    );

    expect(await traceSloppers("plan.html", roots)).toEqual([
      { agent: "codex", sessionId: "c1", cwd: "/work/app", lastMentionedAt: "2026-12-02T06:00:00.000Z", wrote: true },
    ]);
  });

  // 書いたセッションを先に、そのあとは話に出てきただけのセッションを新しい順に並べる
  it("書いたセッションを先に、ほかは新しい順に並べる", async () => {
    await writeFile(
      join(roots.claude, "-work-app", "read-old.jsonl"),
      claudeLog("read-old", "/a", [
        { timestamp: "2026-12-01T00:00:00.000Z", content: [{ type: "text", text: "plan.html を見て" }] },
      ]),
    );
    await writeFile(
      join(roots.claude, "-work-app", "read-new.jsonl"),
      claudeLog("read-new", "/b", [
        { timestamp: "2026-12-03T00:00:00.000Z", content: [{ type: "text", text: "plan.html を見て" }] },
      ]),
    );
    await writeFile(
      join(roots.claude, "-work-app", "wrote.jsonl"),
      claudeLog("wrote", "/c", [
        {
          timestamp: "2026-11-30T00:00:00.000Z",
          content: [
            { type: "tool_use", name: "Edit", input: { file_path: "/c/plan.html", old_string: "a", new_string: "b" } },
          ],
        },
      ]),
    );

    expect((await traceSloppers("plan.html", roots)).map((s) => [s.sessionId, s.wrote])).toEqual([
      ["wrote", true],
      ["read-new", false],
      ["read-old", false],
    ]);
  });

  // 名前の一部だけが同じファイル（my-plan.html）を書いても、書いたことにはしない
  it("別のファイルを書いただけなら wrote にしない", async () => {
    await writeFile(
      join(roots.claude, "-work-app", "s1.jsonl"),
      claudeLog("s1", "/work", [
        {
          timestamp: "2026-12-02T00:00:00.000Z",
          content: [{ type: "tool_use", name: "Write", input: { file_path: "/work/my-plan.html", content: "x" } }],
        },
      ]),
    );

    expect((await traceSloppers("plan.html", roots)).map((s) => s.wrote)).toEqual([false]);
  });

  // サブエージェントなどの記録（セッションのフォルダの中）は、話しかける相手ではないので除く
  it("Claude Code のセッションのフォルダの中の記録は除く", async () => {
    await mkdir(join(roots.claude, "-work-app", "s1", "subagents"), { recursive: true });
    await writeFile(
      join(roots.claude, "-work-app", "s1", "subagents", "agent-1.jsonl"),
      claudeLog("s1", "/work", [
        { timestamp: "2026-12-02T00:00:00.000Z", content: [{ type: "text", text: "plan.html" }] },
      ]),
    );

    expect(await traceSloppers("plan.html", roots)).toEqual([]);
  });

  // 記録のフォルダがない（Codex を使っていない）環境でも動く
  it("記録のフォルダがなければ空を返す", async () => {
    expect(await traceSloppers("plan.html", { claude: join(base, "none1"), codex: join(base, "none2") })).toEqual([]);
  });
});
