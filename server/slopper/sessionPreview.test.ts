import { mkdir, mkdtemp, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { previewSession } from "./sessionPreview";
import type { SlopperRoots } from "./traceSloppers";

const jsonl = (lines: unknown[]) => `${lines.map((l) => JSON.stringify(l)).join("\n")}\n`;

const claudeUser = (content: unknown, at: string, extra: object = {}) => ({
  type: "user",
  sessionId: "s1",
  cwd: "/work/app",
  timestamp: at,
  message: { role: "user", content },
  ...extra,
});
const claudeAssistant = (content: unknown[], at: string) => ({
  type: "assistant",
  sessionId: "s1",
  cwd: "/work/app",
  timestamp: at,
  message: { role: "assistant", content },
});

describe("previewSession", () => {
  let roots: SlopperRoots;
  let base: string;

  beforeEach(async () => {
    base = await mkdtemp(join(tmpdir(), "sloqui-preview-"));
    roots = { claude: join(base, "claude"), codex: join(base, "codex") };
    await mkdir(join(roots.claude, "-work-app"), { recursive: true });
    await mkdir(join(roots.codex, "2026", "12", "02"), { recursive: true });
  });

  afterEach(async () => {
    await rm(base, { recursive: true, force: true });
  });

  // Claude Code：人間の指示と応答の text だけを、記録の順に返す。差し込み・ツール・thinking は入れない
  it("Claude Code の指示と応答を、記録の順に返す", async () => {
    const log = join(roots.claude, "-work-app", "s1.jsonl");
    await writeFile(
      log,
      jsonl([
        claudeUser("<local-command-caveat>x", "2026-12-02T00:00:00.000Z", { isMeta: true }),
        claudeUser("<command-name>/model</command-name>", "2026-12-02T00:00:01.000Z"),
        claudeUser("設計を考えて", "2026-12-02T00:00:02.000Z"),
        claudeAssistant([{ type: "thinking", thinking: "考え中" }], "2026-12-02T00:00:03.000Z"),
        claudeAssistant([{ type: "text", text: "読みます" }], "2026-12-02T00:00:04.000Z"),
        claudeAssistant([{ type: "tool_use", name: "Read", input: {} }], "2026-12-02T00:00:05.000Z"),
        claudeUser([{ type: "tool_result", content: "中身" }], "2026-12-02T00:00:06.000Z"),
        claudeUser("Stop hook feedback: 短くして", "2026-12-02T00:00:07.000Z", { isMeta: true }),
        claudeUser("<task-notification>終わり</task-notification>", "2026-12-02T00:00:08.000Z"),
        claudeAssistant([{ type: "text", text: "案です" }], "2026-12-02T00:00:09.000Z"),
      ]),
    );
    await utimes(log, new Date("2026-12-02T01:00:00Z"), new Date("2026-12-02T01:00:00Z"));

    expect(await previewSession("claude", "s1", roots)).toEqual({
      agent: "claude",
      sessionId: "s1",
      cwd: "/work/app",
      lastActiveAt: "2026-12-02T01:00:00.000Z",
      head: [
        { role: "user", text: "設計を考えて", at: "2026-12-02T00:00:02.000Z" },
        { role: "assistant", text: "読みます", at: "2026-12-02T00:00:04.000Z" },
        { role: "assistant", text: "案です", at: "2026-12-02T00:00:09.000Z" },
      ],
      tail: [],
      omitted: false,
    });
  });

  // Codex：AGENTS.md などの差し込みを除いた user の文と、assistant の message を返す
  it("Codex の指示と応答を、記録の順に返す", async () => {
    const message = (role: string, type: string, text: string, at: string) => ({
      timestamp: at,
      type: "response_item",
      payload: { type: "message", role, content: [{ type, text }] },
    });
    await writeFile(
      join(roots.codex, "2026", "12", "02", "rollout-2026-12-02T00-00-00-c1.jsonl"),
      jsonl([
        { type: "session_meta", timestamp: "2026-12-02T00:00:00.000Z", payload: { id: "c1", cwd: "/work/api" } },
        message("developer", "input_text", "<permissions>", "2026-12-02T00:00:01.000Z"),
        message("user", "input_text", "# AGENTS.md instructions for /", "2026-12-02T00:00:02.000Z"),
        message("user", "input_text", "API を足して", "2026-12-02T00:00:03.000Z"),
        { type: "response_item", timestamp: "2026-12-02T00:00:04.000Z", payload: { type: "reasoning" } },
        message("assistant", "output_text", "足しました", "2026-12-02T00:00:05.000Z"),
      ]),
    );

    const preview = await previewSession("codex", "c1", roots);

    expect(preview?.cwd).toBe("/work/api");
    expect(preview?.head).toEqual([
      { role: "user", text: "API を足して", at: "2026-12-02T00:00:03.000Z" },
      { role: "assistant", text: "足しました", at: "2026-12-02T00:00:05.000Z" },
    ]);
  });

  // 大きい記録は先頭と末尾だけを読み、間を省いたことを返す。長い text は切ったことを返す
  it("大きい記録は先頭と末尾だけを読み、長い text は切る", async () => {
    const lines = Array.from({ length: 200 }, (_, i) =>
      claudeUser(
        `指示${String(i).padStart(3, "0")}`,
        `2026-12-02T00:${String(Math.floor(i / 60)).padStart(2, "0")}:${String(i % 60).padStart(2, "0")}.000Z`,
      ),
    );
    lines[0] = claudeUser("あ".repeat(50), "2026-12-02T00:00:00.000Z");
    await writeFile(join(roots.claude, "-work-app", "s1.jsonl"), jsonl(lines));

    const preview = await previewSession("claude", "s1", roots, { headBytes: 2000, tailBytes: 2000, textLength: 10 });

    expect(preview?.omitted).toBe(true);
    expect(preview?.head[0]).toEqual({
      role: "user",
      text: "あ".repeat(10),
      at: "2026-12-02T00:00:00.000Z",
      truncated: true,
    });
    expect(preview?.head.length).toBeLessThan(200);
    expect(preview?.tail.at(-1)?.text).toBe("指示199");
    expect(preview?.tail.length).toBeLessThan(200);
  });

  // Codex のサブエージェント（guardian など）の記録は読まない
  it("Codex のサブエージェントの記録は null を返す", async () => {
    await writeFile(
      join(roots.codex, "2026", "12", "02", "rollout-2026-12-02T00-00-00-g1.jsonl"),
      jsonl([
        { type: "session_meta", payload: { id: "g1", cwd: "/work/api", source: { subagent: { other: "guardian" } } } },
      ]),
    );

    expect(await previewSession("codex", "g1", roots)).toBeNull();
  });

  // 記録にない sessionId と、フォルダの外を指す sessionId は見つからないとする
  it.each([
    ["記録にない", "claude", "none"],
    ["../ を含む", "claude", "../-work-app/s1"],
    ["Codex で記録にない", "codex", "c9"],
  ] as const)("%s sessionId は null を返す", async (_label, agent, sessionId) => {
    await writeFile(join(roots.claude, "-work-app", "s1.jsonl"), jsonl([claudeUser("x", "2026-12-02T00:00:00.000Z")]));

    expect(await previewSession(agent, sessionId, roots)).toBeNull();
  });
});
