export type SlopperKind = "claude" | "codex";

export type SessionSummary = {
  agent: SlopperKind;
  sessionId: string;
  cwd: string;
  firstPrompt: string;
  startedAt: string | null;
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

// 語を入れていれば、その語が記録に出てくるセッションに絞って聞く。月（YYYY-MM）を選んでいれば、その月に始めたものに絞る
export function recentSessionsUrl(query: string, month = ""): string {
  const word = query.trim();
  const search = [word && `query=${encodeURIComponent(word)}`, month && `month=${encodeURIComponent(month)}`]
    .filter(Boolean)
    .join("&");
  return search ? `/api/sessions/recent?${search}` : "/api/sessions/recent";
}

// 選んでいた月が、新しい月の一覧から消えたら「すべての月」（空）に戻す
export function keepMonth(month: string, months: string[]): string {
  return months.includes(month) ? month : "";
}

// 月の選択肢に出す文言。"2026-03" は「2026年3月に始めた」
export function monthLabel(month: string): string {
  const [year, mon] = month.split("-");
  return `${year}年${Number(mon)}月に始めた`;
}
