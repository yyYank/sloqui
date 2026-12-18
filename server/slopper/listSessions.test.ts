import { mkdir, mkdtemp, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { listSessions } from "./listSessions";
import type { SlopperRoots } from "./traceSloppers";

const jsonl = (lines: unknown[]) => `${lines.map((l) => JSON.stringify(l)).join("\n")}\n`;

// Claude Code の記録：コマンドの包みや isMeta の行のあとに、人間の指示の行がある。
// 実物と同じく、先頭の数行には timestamp がなく、人間の指示の行で初めて timestamp が出てくる
function claudeLog(sessionId: string, cwd: string, prompt: string, startedAt?: Date) {
  const timestamp = startedAt?.toISOString();
  return jsonl([
    { type: "permission-mode", sessionId },
    { type: "user", sessionId, cwd, isMeta: true, message: { role: "user", content: "<local-command-caveat>x" } },
    { type: "user", sessionId, cwd, message: { role: "user", content: "<command-name>/model</command-name>" } },
    { type: "user", sessionId, cwd, timestamp, message: { role: "user", content: prompt } },
    {
      type: "assistant",
      sessionId,
      cwd,
      timestamp,
      message: { role: "assistant", content: [{ type: "text", text: "了解です" }] },
    },
    { type: "user", sessionId, cwd, message: { role: "user", content: "二つ目の指示" } },
  ]);
}

// Codex の記録：session_meta に id と cwd。人間の指示は event_msg の user_message。始めた日時は session_meta の timestamp
function codexLog(id: string, cwd: string, prompt: string, source: unknown = "cli", startedAt?: Date) {
  return jsonl([
    { type: "session_meta", timestamp: startedAt?.toISOString(), payload: { id, cwd, source } },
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
  async function put(path: string, text: string, mtime: string | Date) {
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

  // Claude Code と Codex のセッションを、最後の日時の新しい順に混ぜて返す。始めた日時は記録の中の最初の timestamp
  it("Claude Code と Codex のセッションを新しい順に返す", async () => {
    await put(
      join(roots.claude, "-work-app", "s1.jsonl"),
      claudeLog("s1", "/work/app", "設計を考えて", new Date("2026-12-02T00:30:00Z")),
      "2026-12-02T01:00:00Z",
    );
    await put(
      join(roots.codex, "2026", "12", "02", "rollout-c1.jsonl"),
      codexLog("c1", "/work/api", "API を足して", "cli", new Date("2026-12-01T23:00:00Z")),
      "2026-12-02T02:00:00Z",
    );

    expect((await listSessions(roots)).sessions).toEqual([
      {
        agent: "codex",
        sessionId: "c1",
        cwd: "/work/api",
        firstPrompt: "API を足して",
        startedAt: "2026-12-01T23:00:00.000Z",
        lastActiveAt: "2026-12-02T02:00:00.000Z",
      },
      {
        agent: "claude",
        sessionId: "s1",
        cwd: "/work/app",
        firstPrompt: "設計を考えて",
        startedAt: "2026-12-02T00:30:00.000Z",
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

  // 55 件のセッションを、1 分ずつずらした最後の日時で置く（s00 が一番古い）
  async function put55(startedAt?: (i: number) => Date) {
    for (let i = 0; i < 55; i++) {
      const id = `s${String(i).padStart(2, "0")}`;
      await put(
        join(roots.claude, "-work-app", `${id}.jsonl`),
        claudeLog(id, "/work/app", i % 2 === 0 ? "偶数の指示" : "奇数の指示", startedAt?.(i)),
        `2026-12-02T01:${String(i).padStart(2, "0")}:00Z`,
      );
    }
  }

  // 読んでいない記録が残っていれば、nextBefore に返した最後の 1 件の lastActiveAt を返す。
  // before を渡すと、その日時より古いものから続きを返し、前の応答と重ならない。続きがなくなれば nextBefore は null
  it("before で続きを返し、続きがなくなれば nextBefore を null にする", async () => {
    await put55();

    const first = await listSessions(roots);
    expect(first.sessions.at(-1)?.sessionId).toBe("s05");
    expect(first.nextBefore).toBe("2026-12-02T01:05:00.000Z");

    const second = await listSessions(roots, { before: new Date(first.nextBefore ?? "") });
    expect(second.sessions.map((s) => s.sessionId)).toEqual(["s04", "s03", "s02", "s01", "s00"]);
    expect(second.nextBefore).toBeNull();
  });

  // ちょうど読み終えたときも、続きはないので nextBefore は null
  it("記録を全部読んだら nextBefore を null にする", async () => {
    await put(
      join(roots.claude, "-work-app", "s1.jsonl"),
      claudeLog("s1", "/work/app", "指示"),
      "2026-12-02T01:00:00Z",
    );

    expect((await listSessions(roots)).nextBefore).toBeNull();
  });

  // before と query・month を一緒に渡すと、絞り込んだ中での続きを返す
  it("before と query・month を一緒に渡すと、絞り込んだ中の続きを返す", async () => {
    // 偶数は 12 月、奇数は 11 月に始めた
    await put55((i) => (i % 2 === 0 ? new Date(2026, 11, 1, 12) : new Date(2026, 10, 1, 12)));

    const { sessions, nextBefore } = await listSessions(roots, {
      query: "偶数",
      month: "2026-12",
      before: new Date("2026-12-02T01:10:00Z"),
    });

    expect(sessions.map((s) => s.sessionId)).toEqual(["s08", "s06", "s04", "s02", "s00"]);
    expect(nextBefore).toBeNull();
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
    expect(await listSessions({ claude: join(base, "none1"), codex: join(base, "none2") })).toEqual({
      sessions: [],
      months: [],
      nextBefore: null,
    });
  });

  // 始めた日時と最後に動いた日時を決めて、セッションを置く（日時はローカルの時刻）
  //   s1：11/30 23:59:59 に始め、12/3 まで続けた
  //   s2：12/1 0:00 に始めた
  //   s3：12/2 に始めた
  //   c1：10/15 に始めた（Codex）
  //   s4：始めた日時が取れない（timestamp がない）
  async function putAcrossMonths() {
    const claude = (id: string) => join(roots.claude, "-work-app", `${id}.jsonl`);
    await put(
      claude("s1"),
      claudeLog("s1", "/work/app", "11 月の slop dump", new Date(2026, 10, 30, 23, 59, 59)),
      new Date(2026, 11, 3, 9, 0, 0),
    );
    await put(
      claude("s2"),
      claudeLog("s2", "/work/app", "12 月の話", new Date(2026, 11, 1, 0, 0, 0)),
      new Date(2026, 11, 1, 1, 0, 0),
    );
    await put(
      claude("s3"),
      claudeLog("s3", "/work/app", "12 月の slop dump", new Date(2026, 11, 2, 8, 0, 0)),
      new Date(2026, 11, 2, 9, 0, 0),
    );
    await put(
      join(roots.codex, "2026", "12", "02", "rollout-c1.jsonl"),
      codexLog("c1", "/work/api", "10 月の slop dump", "cli", new Date(2026, 9, 15, 12, 0, 0)),
      new Date(2026, 9, 15, 13, 0, 0),
    );
    await put(claude("s4"), claudeLog("s4", "/work/app", "日時のない記録"), new Date(2026, 11, 4, 9, 0, 0));
  }

  // 先頭に timestamp のない行が続いても、最初に出てくる timestamp を始めた日時にする
  it("最初に出てくる timestamp を始めた日時にする", async () => {
    await putAcrossMonths();

    const { sessions } = await listSessions(roots);

    expect(sessions.map((s) => [s.sessionId, s.startedAt])).toEqual([
      ["s4", null],
      ["s1", new Date(2026, 10, 30, 23, 59, 59).toISOString()],
      ["s3", new Date(2026, 11, 2, 8, 0, 0).toISOString()],
      ["s2", new Date(2026, 11, 1, 0, 0, 0).toISOString()],
      ["c1", new Date(2026, 9, 15, 12, 0, 0).toISOString()],
    ]);
  });

  // month を渡すと、その月に始めたセッションだけを、最後に動いた日時の新しい順に返す。
  // 月の境目はローカルの時刻で区切り、先月に始めて今月も続けたセッションは先月に入る
  it("month の月に始めたセッションに絞る", async () => {
    await putAcrossMonths();

    expect((await listSessions(roots, { month: "2026-12" })).sessions.map((s) => s.sessionId)).toEqual(["s3", "s2"]);
    expect((await listSessions(roots, { month: "2026-11" })).sessions.map((s) => s.sessionId)).toEqual(["s1"]);
  });

  // month と query を両方渡すと、両方に当てはまるものだけを返す
  it("month と query の両方に当てはまるものに絞る", async () => {
    await putAcrossMonths();

    const { sessions } = await listSessions(roots, { query: "slop dump", month: "2026-12" });

    expect(sessions.map((s) => s.sessionId)).toEqual(["s3"]);
  });

  // months はセッションを始めた月を新しい順に重複なく返し、month を渡しても減らない
  it("始めた月を新しい順に返し、month では減らさない", async () => {
    await putAcrossMonths();

    expect((await listSessions(roots)).months).toEqual(["2026-12", "2026-11", "2026-10"]);
    expect((await listSessions(roots, { month: "2026-11" })).months).toEqual(["2026-12", "2026-11", "2026-10"]);
  });

  // query があれば、months はその語が出てくる記録の月だけにする
  it("query があれば、その語が出てくる記録の月だけを返す", async () => {
    await putAcrossMonths();

    expect((await listSessions(roots, { query: "12 月" })).months).toEqual(["2026-12"]);
  });
});
