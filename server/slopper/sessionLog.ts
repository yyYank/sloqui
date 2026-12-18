import { open } from "node:fs/promises";

// Claude Code・Codex の記録（jsonl）の 1 行
export type Entry = {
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

// 記録の先頭の bytes バイトだけを読み、1 行 1 件にする
export async function readHead(path: string, bytes: number): Promise<Entry[]> {
  const file = await open(path, "r");
  try {
    const buffer = Buffer.alloc(bytes);
    const { bytesRead } = await file.read(buffer, 0, bytes, 0);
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

export function texts(content: unknown): string[] {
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

// Claude Code がコマンドの実行などで差し込む行は、人間の指示として扱わない
export const isClaudeInjected = (text: string) => /^<(command-|local-command-)/.test(text.trim());

// Codex が AGENTS.md や環境の説明として差し込む user の文は、人間の指示として扱わない
export const isCodexInjected = (text: string) =>
  text.trim().startsWith("# AGENTS.md instructions") || text.trim().startsWith("<");
