import { describe, expect, it, vi } from "vitest";
import { createClaudeSlopper } from "./claudeSlopper";
import { ASK_TIMEOUT_MS, type Exec } from "./slopper";

const reply = (result: string, sessionId: string) => ({
  stdout: JSON.stringify({ type: "result", result, session_id: sessionId }),
});

describe("ClaudeSlopper", () => {
  // 最初は元のセッションを fork して話し、元の作業セッションには書き込まない。道具は読み取りと Web 検索だけ。
  // 指示文は前置きを付けず、受け取ったまま stdin に渡す
  it("最初は元のセッションを fork し、読み取りと Web 検索の道具だけで答えてもらう", async () => {
    const exec = vi.fn<Exec>().mockResolvedValue(reply("答えです", "forked-1"));

    const result = await createClaudeSlopper(exec).ask({ sessionId: "s1", cwd: "/repo" }, "質問");

    expect(result).toEqual({ reply: "答えです", sessionId: "forked-1" });
    expect(exec).toHaveBeenCalledWith(
      "claude",
      [
        "-p",
        "--resume",
        "s1",
        "--fork-session",
        "--output-format",
        "json",
        "--tools",
        "Read,Grep,Glob,WebSearch",
        "--allowedTools",
        "WebSearch",
      ],
      { cwd: "/repo", stdin: "質問", timeoutMs: ASK_TIMEOUT_MS },
    );
  });

  // 2 回目からは、fork した先のセッションで会話を続ける
  it("fork 済みなら、そのセッションの続きとして話す", async () => {
    const exec = vi.fn<Exec>().mockResolvedValue(reply("続きの答え", "forked-1"));

    await createClaudeSlopper(exec).ask({ sessionId: "s1", cwd: "/repo", forkedSessionId: "forked-1" }, "続き");

    expect(exec.mock.calls[0]?.[1]).toEqual([
      "-p",
      "--resume",
      "forked-1",
      "--output-format",
      "json",
      "--tools",
      "Read,Grep,Glob,WebSearch",
      "--allowedTools",
      "WebSearch",
    ]);
  });

  // 書いてよいファイルを渡したときは、そのファイルへの Write だけを許し、ほかは聞かずに断るモードで動かす
  it("writableFile があれば、そのファイルへの Write だけを許す", async () => {
    const exec = vi.fn<Exec>().mockResolvedValue(reply("書きました", "forked-1"));

    await createClaudeSlopper(exec).ask({ sessionId: "s1", cwd: "/repo" }, "書いて", { writableFile: "/work/dump.md" });

    expect(exec.mock.calls[0]?.[1]).toEqual([
      "-p",
      "--resume",
      "s1",
      "--fork-session",
      "--output-format",
      "json",
      "--tools",
      "Read,Grep,Glob,WebSearch,Write",
      "--allowedTools",
      "WebSearch,Write(//work/dump.md)",
      "--permission-mode",
      "dontAsk",
    ]);
  });

  // 環境変数を渡されたら、CLI を動かすときに足す
  it("env を渡されたら、CLI を動かすときに足す", async () => {
    const exec = vi.fn<Exec>().mockResolvedValue(reply("答え", "forked-1"));

    await createClaudeSlopper(exec).ask({ sessionId: "s1", cwd: "/repo" }, "質問", { env: { DUMP: "1" } });

    expect(exec.mock.calls[0]?.[2]).toEqual({
      cwd: "/repo",
      stdin: "質問",
      timeoutMs: ASK_TIMEOUT_MS,
      env: { DUMP: "1" },
    });
  });

  // エラーで終わったときは、返事として扱わず失敗にする
  it("is_error の結果は失敗にする", async () => {
    const exec = vi.fn<Exec>().mockResolvedValue({
      stdout: JSON.stringify({ type: "result", is_error: true, result: "セッションがありません", session_id: "x" }),
    });

    await expect(createClaudeSlopper(exec).ask({ sessionId: "s1", cwd: "/repo" }, "質問")).rejects.toThrow(
      "セッションがありません",
    );
  });
});
