import { describe, expect, it, vi } from "vitest";
import { createCodexSlopper } from "./codexSlopper";
import { ASK_TIMEOUT_MS, type Exec } from "./slopper";

// codex exec --json は、1 行 1 件のイベントを出す
const events = (...lines: unknown[]) => ({ stdout: lines.map((l) => JSON.stringify(l)).join("\n") });

describe("CodexSlopper", () => {
  // 最初は元のセッションを fork し、読み取り専用の sandbox で答えてもらう。指示文は受け取ったまま stdin に渡す
  it("最初は元のセッションを fork し、読み取り専用で動かす", async () => {
    const exec = vi
      .fn<Exec>()
      .mockResolvedValue(
        events(
          { type: "thread.started", thread_id: "forked-c1" },
          { type: "item.completed", item: { type: "agent_message", text: "考え中" } },
          { type: "item.completed", item: { type: "agent_message", text: "答えです" } },
          { type: "turn.completed" },
        ),
      );

    const result = await createCodexSlopper(exec).ask({ sessionId: "c1", cwd: "/repo" }, "質問");

    expect(result).toEqual({ reply: "答えです", sessionId: "forked-c1" });
    expect(exec).toHaveBeenCalledWith(
      "codex",
      ["exec", "fork", "--json", "-c", 'sandbox_mode="read-only"', "c1", "-"],
      { cwd: "/repo", stdin: "質問", timeoutMs: ASK_TIMEOUT_MS },
    );
  });

  // 2 回目からは、fork した先のセッションを resume して続ける
  it("fork 済みなら、そのセッションを resume する", async () => {
    const exec = vi
      .fn<Exec>()
      .mockResolvedValue(events({ type: "item.completed", item: { type: "agent_message", text: "続き" } }));

    const result = await createCodexSlopper(exec).ask(
      { sessionId: "c1", cwd: "/repo", forkedSessionId: "forked-c1" },
      "続き",
    );

    expect(result).toEqual({ reply: "続き", sessionId: "forked-c1" });
    expect(exec.mock.calls[0]?.[1]).toEqual([
      "exec",
      "resume",
      "--json",
      "-c",
      'sandbox_mode="read-only"',
      "forked-c1",
      "-",
    ]);
  });

  // 環境変数を渡されたら、CLI を動かすときに足す
  it("env を渡されたら、CLI を動かすときに足す", async () => {
    const exec = vi
      .fn<Exec>()
      .mockResolvedValue(events({ type: "item.completed", item: { type: "agent_message", text: "答え" } }));

    await createCodexSlopper(exec).ask({ sessionId: "c1", cwd: "/repo" }, "質問", { env: { DUMP: "1" } });

    expect(exec.mock.calls[0]?.[2]).toEqual({
      cwd: "/repo",
      stdin: "質問",
      timeoutMs: ASK_TIMEOUT_MS,
      env: { DUMP: "1" },
    });
  });

  // 返事のメッセージがなければ、話せなかったとして失敗にする
  it("返事がなければ失敗にする", async () => {
    const exec = vi.fn<Exec>().mockResolvedValue(events({ type: "error", message: "session not found" }));

    await expect(createCodexSlopper(exec).ask({ sessionId: "c1", cwd: "/repo" }, "質問")).rejects.toThrow(
      "session not found",
    );
  });
});
