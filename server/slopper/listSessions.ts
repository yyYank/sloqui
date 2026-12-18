import { open, readdir, stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import { grepLogs } from "./grepLogs";
import type { SlopperKind, SlopperRoots } from "./traceSloppers";

export type SessionSummary = {
  agent: SlopperKind;
  sessionId: string;
  cwd: string;
  // 最初の人間の指示の先頭（一覧での見出し）
  firstPrompt: string;
  // 記録の最後の日時（記録のファイルを最後に書いた日時）
  lastActiveAt: string;
};

const LIMIT = 50;
const FIRST_PROMPT_LENGTH = 80;
// 最初の指示を探すのに、記録の先頭だけを読む。記録は 1 件で数十 MB になることがある
const HEAD_BYTES = 1024 * 1024;

type Log = { agent: SlopperKind; path: string; mtime: Date };

type Entry = {
  type?: string;
  sessionId?: string;
  cwd?: string;
  isMeta?: boolean;
  message?: { content?: unknown };
  payload?: {
    type?: string;
    id?: string;
    cwd?: string;
    role?: string;
    message?: unknown;
    source?: unknown;
    content?: unknown;
  };
};

async function readHead(path: string): Promise<Entry[]> {
  const file = await open(path, "r");
  try {
    const buffer = Buffer.alloc(HEAD_BYTES);
    const { bytesRead } = await file.read(buffer, 0, HEAD_BYTES, 0);
    return buffer
      .subarray(0, bytesRead)
      .toString("utf8")
      .split("\n")
      .flatMap((line) => {
        try {
          return [JSON.parse(line) as Entry];
        } catch {
          // 書き込み途中の行や、先頭だけ読んで切れた行は読み飛ばす
          return [];
        }
      });
  } finally {
    await file.close();
  }
}

function texts(content: unknown): string[] {
  if (typeof content === "string") {
    return [content];
  }
  if (!Array.isArray(content)) {
    return [];
  }
  return content.flatMap((block) =>
    (block?.type === "text" || block?.type === "input_text") && typeof block.text === "string" ? [block.text] : [],
  );
}

const head = (text: string | undefined) => (text ?? "").trim().slice(0, FIRST_PROMPT_LENGTH);

// Claude Code がコマンドの実行などで差し込む行は、人間の指示として扱わない
const isClaudeInjected = (text: string) => /^<(command-|local-command-)/.test(text.trim());

function summarizeClaude(entries: Entry[], mtime: Date): SessionSummary | null {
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
    lastActiveAt: mtime.toISOString(),
  };
}

// Codex が AGENTS.md や環境の説明として差し込む user の文は、人間の指示として扱わない
const isCodexInjected = (text: string) =>
  text.trim().startsWith("# AGENTS.md instructions") || text.trim().startsWith("<");

function summarizeCodex(entries: Entry[], mtime: Date): SessionSummary | null {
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

// 最近のセッションを新しい順に返す。query があれば、その語が記録に出てくるセッションに絞る
export async function listSessions(roots: SlopperRoots, query?: string): Promise<SessionSummary[]> {
  const find = (dir: string) => (query ? grepLogs(query, dir) : allLogs(dir));
  const [claudePaths, codexPaths] = await Promise.all([find(roots.claude), find(roots.codex)]);
  // Claude Code のセッションは <roots.claude>/<cwd>/<sessionId>.jsonl。その下のフォルダはサブエージェントなどの記録
  const claudeLogs = claudePaths.filter((path) => dirname(dirname(path)) === roots.claude);
  const logs = [...(await withMtime("claude", claudeLogs)), ...(await withMtime("codex", codexPaths))].sort(
    (a, b) => b.mtime.getTime() - a.mtime.getTime(),
  );

  // 全部の記録を読むと遅いので、新しい順に読み、一覧に出せるものが 50 件そろったら止める
  const sessions: SessionSummary[] = [];
  for (const log of logs) {
    if (sessions.length >= LIMIT) {
      break;
    }
    const entries = await readHead(log.path).catch(() => [] as Entry[]);
    const summary = log.agent === "claude" ? summarizeClaude(entries, log.mtime) : summarizeCodex(entries, log.mtime);
    if (summary) {
      sessions.push(summary);
    }
  }
  return sessions;
}
