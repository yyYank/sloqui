import { readdir, stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import { grepLogs } from "./grepLogs";
import { type Entry, isClaudeInjected, isCodexInjected, readHead, texts } from "./sessionLog";
import type { SlopperKind, SlopperRoots } from "./traceSloppers";

export type SessionSummary = {
  agent: SlopperKind;
  sessionId: string;
  cwd: string;
  // 最初の人間の指示の先頭（一覧での見出し）
  firstPrompt: string;
  // 始めた日時（記録の中で最初に出てくる timestamp）。取れなければ null
  startedAt: string | null;
  // 記録の最後の日時（記録のファイルを最後に書いた日時）
  lastActiveAt: string;
};

const LIMIT = 50;
const FIRST_PROMPT_LENGTH = 80;
// 最初の指示を探すのに、記録の先頭だけを読む。記録は 1 件で数十 MB になることがある
const HEAD_BYTES = 1024 * 1024;
// 始めた日時は全部の記録について要るので、先頭を少しだけ読む。
// Claude Code は最初の user の行（8 行以内）、Codex は 1 行目の session_meta に timestamp がある
const START_BYTES = 64 * 1024;
// 一度に開く記録の数。記録は千件を超えることがあるので、開くファイルの数を抑える
const START_CONCURRENCY = 32;

type Log = { agent: SlopperKind; path: string; mtime: Date };
type DatedLog = Log & { startedAt: Date | null };

const head = (text: string | undefined) => (text ?? "").trim().slice(0, FIRST_PROMPT_LENGTH);

function summarizeClaude(entries: Entry[], { mtime, startedAt }: DatedLog): SessionSummary | null {
  const ids = entries.find((e) => e.sessionId && e.cwd);
  if (!ids?.sessionId || !ids.cwd) {
    return null;
  }
  const prompt = entries
    .filter((e) => e.type === "user" && !e.isMeta)
    .flatMap((e) => texts(e.message?.content))
    .find((text) => text.trim() !== "" && !isClaudeInjected(text));
  return {
    agent: "claude",
    sessionId: ids.sessionId,
    cwd: ids.cwd,
    firstPrompt: head(prompt),
    startedAt: startedAt?.toISOString() ?? null,
    lastActiveAt: mtime.toISOString(),
  };
}

function summarizeCodex(entries: Entry[], { mtime, startedAt }: DatedLog): SessionSummary | null {
  const meta = entries.find((e) => e.type === "session_meta")?.payload;
  if (!meta?.id || !meta.cwd) {
    return null;
  }
  // サブエージェント（guardian など）は Codex が内部で作るセッションなので除く
  if (typeof meta.source === "object" && meta.source !== null && "subagent" in meta.source) {
    return null;
  }
  const userMessage = entries.find((e) => e.type === "event_msg" && e.payload?.type === "user_message")?.payload
    ?.message;
  // codex exec で始めたセッションには user_message がないので、差し込まれた文を除いた最初の user の文を使う
  const prompt =
    typeof userMessage === "string"
      ? userMessage
      : entries
          .filter((e) => e.type === "response_item" && e.payload?.type === "message" && e.payload.role === "user")
          .flatMap((e) => texts(e.payload?.content))
          .find((text) => text.trim() !== "" && !isCodexInjected(text));
  return {
    agent: "codex",
    sessionId: meta.id,
    cwd: meta.cwd,
    firstPrompt: head(prompt),
    startedAt: startedAt?.toISOString() ?? null,
    lastActiveAt: mtime.toISOString(),
  };
}

// 記録のフォルダがない環境では、空の一覧にする
async function allLogs(dir: string): Promise<string[]> {
  const names = await readdir(dir, { recursive: true }).catch(() => [] as string[]);
  return names.filter((name) => name.endsWith(".jsonl")).map((name) => join(dir, name));
}

async function withMtime(agent: SlopperKind, paths: string[]): Promise<Log[]> {
  const logs = await Promise.all(
    paths.map((path) =>
      stat(path).then(
        (s) => ({ agent, path, mtime: s.mtime }),
        () => null,
      ),
    ),
  );
  return logs.filter((log): log is Log => log !== null);
}

// 記録の先頭から、最初に出てくる timestamp を始めた日時として取る。取れなければ null
async function readStartedAt(path: string): Promise<Date | null> {
  const entries = await readHead(path, START_BYTES).catch(() => [] as Entry[]);
  for (const entry of entries) {
    if (typeof entry.timestamp === "string") {
      const at = new Date(entry.timestamp);
      return Number.isNaN(at.getTime()) ? null : at;
    }
  }
  return null;
}

async function withStartedAt(logs: Log[]): Promise<DatedLog[]> {
  const dated: DatedLog[] = [];
  for (let i = 0; i < logs.length; i += START_CONCURRENCY) {
    const chunk = logs.slice(i, i + START_CONCURRENCY);
    dated.push(
      ...(await Promise.all(chunk.map(async (log) => ({ ...log, startedAt: await readStartedAt(log.path) })))),
    );
  }
  return dated;
}

// 月は "2026-12" の形。サーバーのローカルの時刻で区切る
export const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

function monthOf(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

// 最近のセッションを新しい順に返す。query があれば、その語が記録に出てくるセッションに絞る。
// month があれば、その月に始めたセッションに絞る（並びは最後に動いた日時の新しい順のまま）。
// before があれば、記録のファイルの更新日時がそれより古いものから続きを返す。
// months はセッションを始めた月の一覧（新しい順）。月を選んだあとも切り替えられるよう、month・before では絞らない。
// nextBefore は、続きを読むときに before に渡す日時。続きがなければ null
export async function listSessions(
  roots: SlopperRoots,
  { query, month, before }: { query?: string; month?: string; before?: Date } = {},
): Promise<{ sessions: SessionSummary[]; months: string[]; nextBefore: string | null }> {
  const find = (dir: string) => (query ? grepLogs(query, dir) : allLogs(dir));
  const [claudePaths, codexPaths] = await Promise.all([find(roots.claude), find(roots.codex)]);
  // Claude Code のセッションは <roots.claude>/<cwd>/<sessionId>.jsonl。その下のフォルダはサブエージェントなどの記録
  const claudeLogs = claudePaths.filter((path) => dirname(dirname(path)) === roots.claude);
  const all = await withStartedAt(
    [...(await withMtime("claude", claudeLogs)), ...(await withMtime("codex", codexPaths))].sort(
      (a, b) => b.mtime.getTime() - a.mtime.getTime(),
    ),
  );
  const months = [...new Set(all.flatMap((log) => (log.startedAt ? [monthOf(log.startedAt)] : [])))].sort().reverse();
  // 始めた日時が取れない記録は、月で絞り込んでいるときは出さない
  const inMonth = month ? all.filter((log) => log.startedAt && monthOf(log.startedAt) === month) : all;
  // 続きを読むときは、前の応答の最後の 1 件より古い記録から読む
  const logs = before ? inMonth.filter((log) => log.mtime.getTime() < before.getTime()) : inMonth;

  // 全部の記録を読むと遅いので、新しい順に読み、一覧に出せるものが 50 件そろったら止める
  const sessions: SessionSummary[] = [];
  let read = 0;
  for (const log of logs) {
    if (sessions.length >= LIMIT) {
      break;
    }
    read++;
    const entries = await readHead(log.path, HEAD_BYTES).catch(() => [] as Entry[]);
    const summary = log.agent === "claude" ? summarizeClaude(entries, log) : summarizeCodex(entries, log);
    if (summary) {
      sessions.push(summary);
    }
  }
  // まだ読んでいない記録が残っていれば、返した最後の 1 件の日時を続きの位置にする
  const nextBefore = read < logs.length ? (sessions.at(-1)?.lastActiveAt ?? null) : null;
  return { sessions, months, nextBefore };
}
