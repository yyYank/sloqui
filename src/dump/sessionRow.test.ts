import { describe, expect, it } from "vitest";
import {
  appendSessions,
  keepMonth,
  monthLabel,
  recentSessionsUrl,
  sessionRow,
  type SessionSummary,
} from "./sessionRow";

describe("sessionRow", () => {
  // 一覧の 1 件には、エージェント・cwd のフォルダ名・最初の指示の先頭・最後の日時を出す
  it("エージェント・フォルダ名・最初の指示・日時を返す", () => {
    const row = sessionRow({
      agent: "codex",
      sessionId: "c1",
      cwd: "/Users/me/work/sloqui",
      firstPrompt: "slop dump を作って",
      startedAt: null,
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
    const row = sessionRow({
      agent: "claude",
      sessionId: "s1",
      cwd: "/",
      firstPrompt: "",
      startedAt: null,
      lastActiveAt: "",
    });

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

describe("recentSessionsUrl の月", () => {
  // 月を選んでいれば month に付ける
  it("月があれば month に付ける", () => {
    expect(recentSessionsUrl("", "2026-11")).toBe("/api/sessions/recent?month=2026-11");
  });

  // 語と月の両方があれば、両方を付ける
  it("語と月の両方を付ける", () => {
    expect(recentSessionsUrl("slop", "2026-11")).toBe("/api/sessions/recent?query=slop&month=2026-11");
  });
});

describe("keepMonth", () => {
  // 選んでいた月が新しい一覧にあれば、そのまま残す
  it("月が一覧にあれば残す", () => {
    expect(keepMonth("2026-11", ["2026-12", "2026-11"])).toBe("2026-11");
  });

  // 選んでいた月が新しい一覧から消えたら、「すべての月」に戻す
  it("月が一覧から消えたら、すべての月に戻す", () => {
    expect(keepMonth("2026-10", ["2026-12", "2026-11"])).toBe("");
  });

  // 「すべての月」はそのまま
  it("すべての月はそのまま", () => {
    expect(keepMonth("", [])).toBe("");
  });
});

describe("monthLabel", () => {
  // 月の選択肢は、始めた月だと分かる文言にし、月の先頭の 0 は付けない
  it("年と月を、始めた月として出す", () => {
    expect(monthLabel("2026-03")).toBe("2026年3月に始めた");
  });
});

describe("recentSessionsUrl の続き", () => {
  // 続きを読むときは、前の応答の nextBefore を before に付ける
  it("before を付ける", () => {
    expect(recentSessionsUrl("slop", "2026-11", "2026-11-30T01:00:00.000Z")).toBe(
      "/api/sessions/recent?query=slop&month=2026-11&before=2026-11-30T01%3A00%3A00.000Z",
    );
  });
});

describe("appendSessions", () => {
  const session = (agent: "claude" | "codex", sessionId: string, firstPrompt = ""): SessionSummary => ({
    agent,
    sessionId,
    cwd: "/w",
    firstPrompt,
    startedAt: null,
    lastActiveAt: "",
  });

  // 続きを後ろに足し、同じセッションは先に出ている方を残す。agent が違えば別のセッション
  it("後ろに足し、同じセッションは先の方を残す", () => {
    const merged = appendSessions(
      [session("claude", "s1", "先"), session("claude", "s2")],
      [session("claude", "s1", "後"), session("codex", "s1"), session("claude", "s3")],
    );

    expect(merged.map((s) => [s.agent, s.sessionId, s.firstPrompt])).toEqual([
      ["claude", "s1", "先"],
      ["claude", "s2", ""],
      ["codex", "s1", ""],
      ["claude", "s3", ""],
    ]);
  });
});
