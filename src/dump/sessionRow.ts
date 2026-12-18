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

// 語を入れていれば、その語が記録に出てくるセッションに絞って聞く。月（YYYY-MM）を選んでいれば、その月に始めたものに絞る。
// 続きを読むときは、前の応答の nextBefore を before に付ける
export function recentSessionsUrl(query: string, month = "", before = ""): string {
  const word = query.trim();
  const search = [
    word && `query=${encodeURIComponent(word)}`,
    month && `month=${encodeURIComponent(month)}`,
    before && `before=${encodeURIComponent(before)}`,
  ]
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

// 続きを今の一覧の後ろに足す。同じセッション（agent と sessionId が同じ）は、先に出ている方を残す
export function appendSessions(current: SessionSummary[], more: SessionSummary[]): SessionSummary[] {
  const key = (s: SessionSummary) => `${s.agent}:${s.sessionId}`;
  const seen = new Set(current.map(key));
  return [...current, ...more.filter((s) => !seen.has(key(s)) && seen.add(key(s)))];
}
