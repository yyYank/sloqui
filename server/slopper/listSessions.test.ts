import { mkdir, mkdtemp, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { listSessions } from "./listSessions";
import type { SlopperRoots } from "./traceSloppers";

const jsonl = (lines: unknown[]) => `${lines.map((l) => JSON.stringify(l)).join("\n")}\n`;

// Claude Code の記録：コマンドの包みや isMeta の行のあとに、人間の指示の行がある
function claudeLog(sessionId: string, cwd: string, prompt: string, reply = "了解です") {
  return jsonl([
    { type: "permission-mode", sessionId },
    { type: "user", sessionId, cwd, isMeta: true, message: { role: "user", content: "<local-command-caveat>x" } },
    { type: "user", sessionId, cwd, message: { role: "user", content: "<command-name>/model</command-name>" } },
    { type: "user", sessionId, cwd, message: { role: "user", content: prompt } },
    { type: "assistant", sessionId, cwd, message: { role: "assistant", content: [{ type: "text", text: reply }] } },
    { type: "user", sessionId, cwd, message: { role: "user", content: "二つ目の指示" } },
  ]);
}

// Codex の記録：session_meta に id と cwd。人間の指示は event_msg の user_message
function codexLog(id: string, cwd: string, prompt: string, source: unknown = "cli") {
  return jsonl([
    { type: "session_meta", payload: { id, cwd, source } },
    {
      type: "response_item",
      payload: { type: "message", role: "user", content: [{ type: "input_text", text: "# AGENTS.md instructions" }] },
    },
    { type: "event_msg", payload: { type: "user_message", message: prompt } },
    { type: "event_msg", payload: { type: "user_message", message: "二つ目の指示" } },
  ]);
}

describe("listSessions", () => {
  let roots: SlopperRoots;
  let base: string;

  // 記録の更新日時を決めて書く
  async function put(path: string, text: string, mtime: string) {
    await writeFile(path, text);
    await utimes(path, new Date(mtime), new Date(mtime));
  }

  beforeEach(async () => {
    base = await mkdtemp(join(tmpdir(), "sloqui-list-"));
    roots = { claude: join(base, "claude"), codex: join(base, "codex") };
    await mkdir(join(roots.claude, "-work-app", "s1", "subagents"), { recursive: true });
    await mkdir(join(roots.codex, "2026", "12", "02"), { recursive: true });
  });

  afterEach(async () => {
    await rm(base, { recursive: true, force: true });
  });

  // Claude Code と Codex のセッションを、最後の日時の新しい順に混ぜて返す
  it("Claude Code と Codex のセッションを新しい順に返す", async () => {
    await put(
      join(roots.claude, "-work-app", "s1.jsonl"),
      claudeLog("s1", "/work/app", "設計を考えて"),
      "2026-12-02T01:00:00Z",
    );
    await put(
      join(roots.codex, "2026", "12", "02", "rollout-c1.jsonl"),
      codexLog("c1", "/work/api", "API を足して"),
      "2026-12-02T02:00:00Z",
    );

    expect((await listSessions(roots)).sessions).toEqual([
      {
        agent: "codex",
        sessionId: "c1",
        cwd: "/work/api",
        firstPrompt: "API を足して",
        lastActiveAt: "2026-12-02T02:00:00.000Z",
      },
      {
        agent: "claude",
        sessionId: "s1",
        cwd: "/work/app",
        firstPrompt: "設計を考えて",
        lastActiveAt: "2026-12-02T01:00:00.000Z",
      },
    ]);
  });

  // 最初の指示は先頭の 80 文字だけを返し、それより後ろの会話は返さない
  it("最初の指示は先頭 80 文字だけにする", async () => {
    await put(
      join(roots.claude, "-work-app", "s1.jsonl"),
      claudeLog("s1", "/work/app", "あ".repeat(100)),
      "2026-12-02T01:00:00Z",
    );

    const {
      sessions: [session],
    } = await listSessions(roots);

    expect(session?.firstPrompt).toBe("あ".repeat(80));
    expect(JSON.stringify(session)).not.toContain("了解です");
  });

  // 新しい順に 50 件までにする
  it("50 件までにする", async () => {
    for (let i = 0; i < 55; i++) {
      const id = `s${String(i).padStart(2, "0")}`;
      await put(
        join(roots.claude, "-work-app", `${id}.jsonl`),
        claudeLog(id, "/work/app", "指示"),
        `2026-12-02T01:${String(i).padStart(2, "0")}:00Z`,
      );
    }

    const { sessions } = await listSessions(roots);

    expect(sessions).toHaveLength(50);
    expect(sessions[0]?.sessionId).toBe("s54");
  });

  // sessionId・cwd が取れない記録と、Claude Code・Codex のサブエージェントの記録は出さない
  it("ID のない記録とサブエージェントの記録を除く", async () => {
    await put(
      join(roots.claude, "-work-app", "s1.jsonl"),
      claudeLog("s1", "/work/app", "本体"),
      "2026-12-02T01:00:00Z",
    );
    await put(
      join(roots.claude, "-work-app", "s1", "subagents", "a1.jsonl"),
      claudeLog("a1", "/work/app", "下請け"),
      "2026-12-02T01:00:00Z",
    );
    await put(join(roots.claude, "-work-app", "noid.jsonl"), jsonl([{ type: "summary" }]), "2026-12-02T01:00:00Z");
    await put(
      join(roots.codex, "2026", "12", "02", "rollout-g1.jsonl"),
      codexLog("g1", "/work/api", "審査", { subagent: { other: "guardian" } }),
      "2026-12-02T01:00:00Z",
    );

    expect((await listSessions(roots)).sessions.map((s) => s.sessionId)).toEqual(["s1"]);
  });

  // 書き込み途中の行があっても、読める行から一覧を作る
  it("書き込み途中の行があってもエラーにしない", async () => {
    await put(
      join(roots.claude, "-work-app", "s1.jsonl"),
      `${claudeLog("s1", "/work/app", "指示")}{"type":"user","mess`,
      "2026-12-02T01:00:00Z",
    );

    expect((await listSessions(roots)).sessions.map((s) => s.sessionId)).toEqual(["s1"]);
  });

  // user_message がない Codex の記録は、注入された指示を除いた最初の user の文を使う
  it("Codex で user_message がなければ、最初の user の文を使う", async () => {
    await put(
      join(roots.codex, "2026", "12", "02", "rollout-c1.jsonl"),
      jsonl([
        { type: "session_meta", payload: { id: "c1", cwd: "/work/api", source: "exec" } },
        ...["# AGENTS.md instructions", "<environment_context>x</environment_context>", "直して"].map((text) => ({
          type: "response_item",
          payload: { type: "message", role: "user", content: [{ type: "input_text", text }] },
        })),
      ]),
      "2026-12-02T01:00:00Z",
    );

    expect((await listSessions(roots)).sessions[0]?.firstPrompt).toBe("直して");
  });

  // query を渡すと、その語が記録に出てくるセッションだけを返す
  it("query の語が出てくるセッションに絞る", async () => {
    await put(
      join(roots.claude, "-work-app", "s1.jsonl"),
      claudeLog("s1", "/work/app", "slop dump を作る"),
      "2026-12-02T01:00:00Z",
    );
    await put(
      join(roots.claude, "-work-app", "s2.jsonl"),
      claudeLog("s2", "/work/app", "別の話"),
      "2026-12-02T02:00:00Z",
    );
    await put(
      join(roots.codex, "2026", "12", "02", "rollout-c1.jsonl"),
      codexLog("c1", "/work/api", "slop dump の API"),
      "2026-12-02T03:00:00Z",
    );

    expect((await listSessions(roots, { query: "slop dump" })).sessions.map((s) => s.sessionId)).toEqual(["c1", "s1"]);
  });

  // 記録のフォルダがなければ、空の一覧にする
  it("記録のフォルダがなければ空を返す", async () => {
    expect(await listSessions({ claude: join(base, "none1"), codex: join(base, "none2") })).toEqual({ sessions: [] });
  });
});
