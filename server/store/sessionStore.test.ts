import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { JsonSessionStore } from "./sessionStore";

describe("JsonSessionStore", () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "sloqui-session-store-"));
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  // まだ選んでいないファイルは、つながっていない
  it("選んでいなければ null を返す", async () => {
    expect(await new JsonSessionStore(join(dir, "sessions.json")).get("/a.md")).toBeNull();
  });

  // ファイルごとに別のセッションを覚え、サーバーを再起動しても読める
  it("ファイルごとに選んだセッションを覚える", async () => {
    const file = join(dir, "sessions.json");
    const store = new JsonSessionStore(file);
    await store.set("/a.md", { agent: "claude", sessionId: "s1", cwd: "/work" });
    await store.set("/b.md", { agent: "codex", sessionId: "c1", cwd: "/work2" });

    const reopened = new JsonSessionStore(file);
    expect(await reopened.get("/a.md")).toEqual({ agent: "claude", sessionId: "s1", cwd: "/work" });
    expect(await reopened.get("/b.md")).toEqual({ agent: "codex", sessionId: "c1", cwd: "/work2" });
  });
});
