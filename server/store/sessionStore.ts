import type { SlopperKind } from "../slopper/traceSloppers";
import { readJson, writeJson } from "./jsonFile";

export type SessionLink = {
  agent: SlopperKind;
  sessionId: string;
  cwd: string;
  // sloqui が fork して話しているセッション。元の作業セッションとは別
  forkedSessionId?: string;
};

type Saved = { links: Record<string, SessionLink> };

// ファイルごとに、話し相手に選んだセッションを覚えておく
export class JsonSessionStore {
  constructor(private readonly file: string) {}

  private async load(): Promise<Saved> {
    const saved = (await readJson(this.file)) as Saved | undefined;
    return { links: saved?.links ?? {} };
  }

  async get(path: string): Promise<SessionLink | null> {
    return (await this.load()).links[path] ?? null;
  }

  async set(path: string, link: SessionLink): Promise<void> {
    const saved = await this.load();
    saved.links[path] = link;
    await writeJson(this.file, saved);
  }
}
