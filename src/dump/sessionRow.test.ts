import { describe, expect, it } from "vitest";
import { recentSessionsUrl, sessionRow } from "./sessionRow";

describe("sessionRow", () => {
  // 一覧の 1 件には、エージェント・cwd のフォルダ名・最初の指示の先頭・最後の日時を出す
  it("エージェント・フォルダ名・最初の指示・日時を返す", () => {
    const row = sessionRow({
      agent: "codex",
      sessionId: "c1",
      cwd: "/Users/me/work/sloqui",
      firstPrompt: "slop dump を作って",
      lastActiveAt: "2026-12-18T00:30:00.000Z",
    });

    expect(row).toEqual({
      agent: "Codex",
      folder: "sloqui",
      prompt: "slop dump を作って",
      time: new Date("2026-12-18T00:30:00.000Z").toLocaleString("ja-JP", { dateStyle: "short", timeStyle: "short" }),
    });
  });

  // 最初の指示が取れなかったセッションは、そのことが分かるようにする
  it("最初の指示がなければ、ないことを出す", () => {
    const row = sessionRow({ agent: "claude", sessionId: "s1", cwd: "/", firstPrompt: "", lastActiveAt: "" });

    expect(row).toMatchObject({ agent: "Claude Code", folder: "/", prompt: "（最初の指示なし）", time: "" });
  });
});

describe("recentSessionsUrl", () => {
  // 語がなければ、最近のセッションをそのまま聞く
  it("語がなければ query を付けない", () => {
    expect(recentSessionsUrl("  ")).toBe("/api/sessions/recent");
  });

  // 語があれば、前後の空白を除いて query に付ける
  it("語があれば query に付ける", () => {
    expect(recentSessionsUrl(" slop dump ")).toBe("/api/sessions/recent?query=slop%20dump");
  });
});
