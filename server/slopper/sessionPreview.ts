import { readdir, stat } from "node:fs/promises";
import { basename, join } from "node:path";
import { type Entry, isClaudeInjected, isCodexInjected, readHead, readTail, texts } from "./sessionLog";
import type { SlopperKind, SlopperRoots } from "./traceSloppers";

export type Turn = {
  role: "user" | "assistant";
  text: string;
  at: string;
  // 長いので後ろを切ったか
  truncated?: boolean;
};

export type SessionPreview = {
  agent: SlopperKind;
  sessionId: string;
  cwd: string;
  lastActiveAt: string;
  // 記録の先頭のやりとり。記録が小さければ、これが全部
  head: Turn[];
  // 記録の末尾のやりとり。omitted のときだけ
  tail: Turn[];
  // 記録が大きく、head と tail の間を読まずに省いたか
  omitted: boolean;
};

type Limits = { headBytes: number; tailBytes: number; textLength: number };

// 記録は 1 件で数十 MB になることがあるので、先頭と末尾だけを読む
const DEFAULT_LIMITS: Limits = { headBytes: 1024 * 1024, tailBytes: 1024 * 1024, textLength: 2000 };

// path に使うので、フォルダの外を指せない形の ID だけを受け付ける
const ID_PATTERN = /^[A-Za-z0-9-]+$/;

// Claude Code のセッションは <roots.claude>/<cwd>/<sessionId>.jsonl
async function findClaudeLog(sessionId: string, root: string): Promise<string | null> {
  const dirs = await readdir(root, { withFileTypes: true }).catch(() => []);
  for (const dir of dirs.filter((d) => d.isDirectory())) {
    const path = join(root, dir.name, `${sessionId}.jsonl`);
    if (
      await stat(path).then(
        (s) => s.isFile(),
        () => false,
      )
    ) {
      return path;
    }
  }
  return null;
}

// Codex のセッションは <roots.codex>/<年>/<月>/<日>/rollout-<日時>-<sessionId>.jsonl
async function findCodexLog(sessionId: string, root: string): Promise<string | null> {
  const names = await readdir(root, { recursive: true }).catch(() => [] as string[]);
  const name = names.find((n) => basename(n).endsWith(`-${sessionId}.jsonl`));
  return name ? join(root, name) : null;
}

function claudeTurns(entries: Entry[]): Omit<Turn, "truncated">[] {
  return entries.flatMap((e): Omit<Turn, "truncated">[] => {
    if (e.type === "user" && !e.isMeta) {
      return texts(e.message?.content)
        .filter((text) => text.trim() !== "" && !isClaudeInjected(text))
        .map((text) => ({ role: "user" as const, text, at: e.timestamp ?? "" }));
    }
    if (e.type === "assistant") {
      return texts(e.message?.content).map((text) => ({ role: "assistant" as const, text, at: e.timestamp ?? "" }));
    }
    return [];
  });
}

function codexTurns(entries: Entry[]): Omit<Turn, "truncated">[] {
  return entries.flatMap((e): Omit<Turn, "truncated">[] => {
    if (e.type !== "response_item" || e.payload?.type !== "message") {
      return [];
    }
    if (e.payload.role === "user") {
      return texts(e.payload.content)
        .filter((text) => text.trim() !== "" && !isCodexInjected(text))
        .map((text) => ({ role: "user" as const, text, at: e.timestamp ?? "" }));
    }
    if (e.payload.role === "assistant") {
      return texts(e.payload.content).map((text) => ({ role: "assistant" as const, text, at: e.timestamp ?? "" }));
    }
    return [];
  });
}

// 選んだセッションの、人間の指示とエージェントの応答を返す。ツールの呼び出し・結果・thinking は入れない。
// 記録のファイルは agent と sessionId から探し、画面から path は受け取らない
export async function previewSession(
  agent: SlopperKind,
  sessionId: string,
  roots: SlopperRoots,
  limits: Limits = DEFAULT_LIMITS,
): Promise<SessionPreview | null> {
  if (!ID_PATTERN.test(sessionId)) {
    return null;
  }
  const path =
    agent === "claude" ? await findClaudeLog(sessionId, roots.claude) : await findCodexLog(sessionId, roots.codex);
  const info = path ? await stat(path).catch(() => null) : null;
  if (!path || !info) {
    return null;
  }
  const omitted = info.size > limits.headBytes + limits.tailBytes;
  const headEntries = await readHead(path, omitted ? limits.headBytes : info.size);
  const tailEntries = omitted ? await readTail(path, info.size, limits.tailBytes) : [];

  // Codex のサブエージェント（guardian など）は、一覧と同じく読まない
  const source = headEntries.find((e) => e.type === "session_meta")?.payload?.source;
  if (typeof source === "object" && source !== null && "subagent" in source) {
    return null;
  }

  const toTurns = agent === "claude" ? claudeTurns : codexTurns;
  const cut = (turn: Omit<Turn, "truncated">): Turn =>
    turn.text.length > limits.textLength
      ? { ...turn, text: turn.text.slice(0, limits.textLength), truncated: true }
      : turn;
  const cwd =
    agent === "claude"
      ? headEntries.find((e) => e.cwd)?.cwd
      : headEntries.find((e) => e.type === "session_meta")?.payload?.cwd;

  return {
    agent,
    sessionId,
    cwd: cwd ?? "",
    lastActiveAt: info.mtime.toISOString(),
    head: toTurns(headEntries).map(cut),
    tail: toTurns(tailEntries).map(cut),
    omitted,
  };
}
