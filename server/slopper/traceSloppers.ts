import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { basename, dirname } from "node:path";
import { promisify } from "node:util";

export type SlopperKind = "claude" | "codex";

export type SlopperCandidate = {
  agent: SlopperKind;
  sessionId: string;
  cwd: string;
  // そのファイル名が最後に出てきた日時
  lastMentionedAt: string;
  // そのファイルを書いた（Write・Edit・apply_patch した）セッションか
  wrote: boolean;
};

export type SlopperRoots = {
  claude: string;
  codex: string;
};

type LogEntry = {
  type?: string;
  timestamp?: string;
  sessionId?: string;
  cwd?: string;
  message?: { content?: unknown };
  payload?: { type?: string; id?: string; cwd?: string; input?: unknown; arguments?: unknown };
};

const CLAUDE_WRITE_TOOLS = new Set(["Write", "Edit", "MultiEdit", "NotebookEdit"]);

const run = promisify(execFile);

// 記録は全部で数百 MB になるので、まず rg でファイル名を含む記録だけに絞る（macOS の grep では数秒かかる）。
// シェルは通さず、ファイル名がオプションと読まれないよう -- の後ろに置く
async function grepLogs(fileName: string, dir: string): Promise<string[]> {
  try {
    const { stdout } = await run(
      "rg",
      ["--files-with-matches", "--fixed-strings", "--no-ignore", "--hidden", "--glob", "*.jsonl", "--", fileName, dir],
      { maxBuffer: 16 * 1024 * 1024 },
    );
    return stdout.split("\n").filter((line) => line !== "");
  } catch (error) {
    // rg が入っていないときは、探せないことをサーバーのログに残す
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      console.error("[sloqui] rg (ripgrep) が見つからないため、セッションを探せません");
    }
    // 見つからない（終了コード 1）・フォルダがない（2）は、候補なしとして扱う
    return [];
  }
}

function parseLines(text: string, keep: (line: string) => boolean): LogEntry[] {
  const entries: LogEntry[] = [];
  for (const line of text.split("\n")) {
    if (!keep(line)) {
      continue;
    }
    try {
      entries.push(JSON.parse(line));
    } catch {
      // 書き込み途中の最後の行などは読み飛ばす
    }
  }
  return entries;
}

function claudeWrote(entry: LogEntry, fileName: string): boolean {
  const content = entry.message?.content;
  if (!Array.isArray(content)) {
    return false;
  }
  return content.some(
    (block) =>
      block?.type === "tool_use" &&
      CLAUDE_WRITE_TOOLS.has(block.name) &&
      typeof block.input?.file_path === "string" &&
      basename(block.input.file_path) === fileName,
  );
}

function codexWrote(entry: LogEntry, fileName: string): boolean {
  const input = entry.payload?.input ?? entry.payload?.arguments;
  if (typeof input !== "string") {
    return false;
  }
  for (const match of input.matchAll(/\*\*\* (?:Add|Update) File: (.+)/g)) {
    if (basename(match[1]?.trim() ?? "") === fileName) {
      return true;
    }
  }
  return false;
}

function summarize(
  agent: SlopperKind,
  entries: LogEntry[],
  ids: { sessionId?: string; cwd?: string },
  wrote: (entry: LogEntry) => boolean,
): SlopperCandidate | null {
  if (!ids.sessionId || !ids.cwd) {
    return null;
  }
  const timestamps = entries.map((e) => e.timestamp ?? "").filter((t) => t !== "");
  return {
    agent,
    sessionId: ids.sessionId,
    cwd: ids.cwd,
    lastMentionedAt: timestamps.sort().at(-1) ?? "",
    wrote: entries.some(wrote),
  };
}

async function readClaude(log: string, fileName: string): Promise<SlopperCandidate | null> {
  const text = await readFile(log, "utf8");
  const mentions = parseLines(text, (line) => line.includes(fileName));
  // sessionId と cwd は、ファイル名が出てこない行にしかないこともある
  const ids =
    mentions.find((e) => e.sessionId && e.cwd) ?? parseLines(text, (line) => line.includes('"cwd"')).find((e) => e.cwd);
  return summarize("claude", mentions, { sessionId: ids?.sessionId, cwd: ids?.cwd }, (e) => claudeWrote(e, fileName));
}

async function readCodex(log: string, fileName: string): Promise<SlopperCandidate | null> {
  const text = await readFile(log, "utf8");
  const mentions = parseLines(text, (line) => line.includes(fileName));
  const meta = parseLines(text, (line) => line.includes('"session_meta"')).find((e) => e.type === "session_meta");
  return summarize("codex", mentions, { sessionId: meta?.payload?.id, cwd: meta?.payload?.cwd }, (e) =>
    codexWrote(e, fileName),
  );
}

// ファイル名が出てくる Claude Code・Codex のセッションを探す。
// ファイルは書かれたあとに移動されることがあるので、絶対 path ではなくファイル名で探す
export async function traceSloppers(fileName: string, roots: SlopperRoots): Promise<SlopperCandidate[]> {
  // Claude Code のセッションは <roots.claude>/<cwd>/<sessionId>.jsonl。その下のフォルダはサブエージェントなどの記録
  const claudeLogs = (await grepLogs(fileName, roots.claude)).filter((log) => dirname(dirname(log)) === roots.claude);
  const codexLogs = await grepLogs(fileName, roots.codex);

  const candidates = await Promise.all([
    ...claudeLogs.map((log) => readClaude(log, fileName)),
    ...codexLogs.map((log) => readCodex(log, fileName)),
  ]);

  return candidates
    .filter((c): c is SlopperCandidate => c !== null)
    .sort((a, b) => Number(b.wrote) - Number(a.wrote) || b.lastMentionedAt.localeCompare(a.lastMentionedAt));
}
