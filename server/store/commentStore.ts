import { readJson, writeJson } from "./jsonFile";

export type SavedMessage = { from: "you" | "slopper"; text: string };

// 表示した場所へのコメントと、それについての Slopper との会話
export type SavedComment = {
  id: number;
  path: string;
  absolutePath: string;
  line: number;
  endLine: number;
  text: string;
  body: string;
  messages: SavedMessage[];
};

type Saved = { comments: Record<string, SavedComment[]> };

function parseMessage(value: unknown): SavedMessage | null {
  const m = value as Partial<SavedMessage> | null;
  if (typeof m !== "object" || m === null || (m.from !== "you" && m.from !== "slopper") || typeof m.text !== "string") {
    return null;
  }
  return { from: m.from, text: m.text };
}

function parseComment(value: unknown): SavedComment | null {
  const c = value as Record<string, unknown> | null;
  if (typeof c !== "object" || c === null || !Array.isArray(c.messages)) {
    return null;
  }
  const { id, path, absolutePath, line, endLine, text, body } = c;
  if (
    typeof id !== "number" ||
    typeof path !== "string" ||
    typeof absolutePath !== "string" ||
    typeof line !== "number" ||
    typeof endLine !== "number" ||
    typeof text !== "string" ||
    typeof body !== "string"
  ) {
    return null;
  }
  const messages = c.messages.map(parseMessage);
  if (messages.some((m) => m === null)) {
    return null;
  }
  return { id, path, absolutePath, line, endLine, text, body, messages: messages as SavedMessage[] };
}

// 画面から来た値から、決まった形のコメントだけを取り出す。1 つでも形が違えば null にする
export function parseComments(value: unknown): SavedComment[] | null {
  if (!Array.isArray(value)) {
    return null;
  }
  const comments = value.map(parseComment);
  return comments.some((c) => c === null) ? null : (comments as SavedComment[]);
}

// ファイルごとに、コメントと Slopper との会話を覚えておく
export class JsonCommentStore {
  constructor(private readonly file: string) {}

  private async load(): Promise<Saved> {
    const saved = (await readJson(this.file)) as Saved | undefined;
    return { comments: saved?.comments ?? {} };
  }

  async get(paths: string[]): Promise<SavedComment[]> {
    const saved = await this.load();
    return paths.flatMap((path) => saved.comments[path] ?? []);
  }

  // 渡したファイルの分だけを置き換える。ほかのファイルのコメントには触らない
  async set(paths: string[], comments: SavedComment[]): Promise<void> {
    const saved = await this.load();
    for (const path of paths) {
      const own = comments.filter((c) => c.absolutePath === path);
      if (own.length > 0) {
        saved.comments[path] = own;
      } else {
        delete saved.comments[path];
      }
    }
    await writeJson(this.file, saved);
  }
}
