export type SlopperKind = "claude" | "codex";

export type SessionSummary = {
  agent: SlopperKind;
  sessionId: string;
  cwd: string;
  firstPrompt: string;
  lastActiveAt: string;
};

export type SessionRow = { agent: string; folder: string; prompt: string; time: string };

const AGENT_LABEL: Record<SlopperKind, string> = { claude: "Claude Code", codex: "Codex" };

// 一覧の 1 件に出す内容。cwd は長いので、フォルダ名だけにする
export function sessionRow(session: SessionSummary): SessionRow {
  return {
    agent: AGENT_LABEL[session.agent],
    folder: session.cwd.split("/").filter(Boolean).at(-1) ?? session.cwd,
    prompt: session.firstPrompt || "（最初の指示なし）",
    time: session.lastActiveAt
      ? new Date(session.lastActiveAt).toLocaleString("ja-JP", { dateStyle: "short", timeStyle: "short" })
      : "",
  };
}

// 語を入れていれば、その語が記録に出てくるセッションに絞って聞く
export function recentSessionsUrl(query: string): string {
  const word = query.trim();
  return word ? `/api/sessions/recent?query=${encodeURIComponent(word)}` : "/api/sessions/recent";
}
