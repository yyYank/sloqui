import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp as createRawApp } from "./app";
import { JsonCommentStore } from "./store/commentStore";
import { JsonFolderStore } from "./store/folderStore";
import { DUMP_PROMPT, dumpFilePrompt } from "./dump/slopDump";
import { type Slopper, withAnswerOnly } from "./slopper/slopper";
import { JsonSessionStore } from "./store/sessionStore";
import { JsonSettingsStore } from "./store/settingsStore";

// CLI を動かさず、受け取った内容をそのまま返す Slopper
function fakeSlopper(): Slopper {
  return {
    ask: async (session, prompt) => ({ reply: `返事：${prompt}`, sessionId: session.forkedSessionId ?? "forked-1" }),
  };
}

// 画面からのリクエストと同じく、同じ origin から送ったことを示すヘッダーを付けて呼ぶ
function createApp(
  home: string,
  sloppers: Record<"claude" | "codex", Slopper> = { claude: fakeSlopper(), codex: fakeSlopper() },
  now?: () => Date,
) {
  const app = createRawApp({
    ...(now && { now }),
    home,
    folderStore: new JsonFolderStore(join(home, "data", "folder.json")),
    sessionStore: new JsonSessionStore(join(home, "data", "sessions.json")),
    commentStore: new JsonCommentStore(join(home, "data", "comments.json")),
    settingsStore: new JsonSettingsStore(join(home, "data", "settings.json")),
    sessionRoots: { claude: join(home, ".claude", "projects"), codex: join(home, ".codex", "sessions") },
    orphanCwd: join(home, "data", "orphan-cwd"),
    sloppers,
  });
  return {
    request: (path: string, init: RequestInit = {}) =>
      app.request(path, {
        ...init,
        headers: { "Sec-Fetch-Site": "same-origin", ...(init.headers as Record<string, string>) },
      }),
  };
}

function postFolder(app: ReturnType<typeof createApp>, path: string) {
  return app.request("/api/folder", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ path }),
  });
}

describe("app", () => {
  let home: string;

  beforeEach(async () => {
    home = await mkdtemp(join(tmpdir(), "sloqui-app-"));
    await mkdir(join(home, "work"));
    await writeFile(join(home, "work", "plan.md"), "# 計画");
    await writeFile(join(home, "secret.md"), "見せない");
  });

  afterEach(async () => {
    await rm(home, { recursive: true, force: true });
  });

  // サーバーが起動していることを画面から確認できる
  it("GET /api/health で ok を返す", async () => {
    const res = await createApp(home).request("/api/health");

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok" });
  });

  // 入力欄で打っている途中の path の候補を返す
  it("GET /api/complete でフォルダの候補を返す", async () => {
    const res = await createApp(home).request("/api/complete?input=~/wo");

    expect(await res.json()).toEqual({ candidates: ["~/work/"] });
  });

  // 指定したフォルダを読み、中の md と html の meta を返す
  it("POST /api/folder でフォルダを読み、meta を返す", async () => {
    const res = await postFolder(createApp(home), "~/work");

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.folder).toBe(join(home, "work"));
    expect(body.docs.map((d: { path: string }) => d.path)).toEqual([join(home, "work", "plan.md")]);
  });

  // 画面を読み込み直しても、選んだフォルダが残る
  it("GET /api/folder で、選んだフォルダを読み直して返す", async () => {
    const app = createApp(home);
    expect(await (await app.request("/api/folder")).json()).toEqual({ folder: null, docs: [] });

    await postFolder(app, "~/work");
    await writeFile(join(home, "work", "new.html"), "<p></p>");

    const body = await (await app.request("/api/folder")).json();
    expect(body.docs.map((d: { relativePath: string }) => d.relativePath)).toEqual(["new.html", "plan.md"]);
  });

  // サーバーを再起動しても、最後に開いたフォルダを覚えている
  it("開いたフォルダは、作り直した app からも読める", async () => {
    await postFolder(createApp(home), "~/work");

    const body = await (await createApp(home).request("/api/folder")).json();

    expect(body.folder).toBe(join(home, "work"));
    expect(body.docs).toHaveLength(1);
  });

  it("フォルダでない path は 400 にする", async () => {
    const res = await postFolder(createApp(home), "~/nothing");

    expect(res.status).toBe(400);
  });

  // 一覧にあるファイルだけ、中身を返す
  it("GET /api/file で、一覧にあるファイルの中身を返す", async () => {
    const app = createApp(home);
    await postFolder(app, "~/work");

    const res = await app.request(`/api/file?path=${encodeURIComponent(join(home, "work", "plan.md"))}`);

    expect(res.status).toBe(200);
    expect(await res.text()).toBe("# 計画");
  });

  // 任意のファイルを読み出す口にならないよう、選んだフォルダの外は返さない
  it("GET /api/file は、一覧にないファイルを 404 にする", async () => {
    const app = createApp(home);
    await postFolder(app, "~/work");

    const res = await app.request(`/api/file?path=${encodeURIComponent(join(home, "secret.md"))}`);

    expect(res.status).toBe(404);
  });
});

describe("app のセッション", () => {
  let home: string;
  let plan: string;

  beforeEach(async () => {
    home = await mkdtemp(join(tmpdir(), "sloqui-app-sessions-"));
    await mkdir(join(home, "work"));
    plan = join(home, "work", "plan.md");
    await writeFile(plan, "# 計画");
    await mkdir(join(home, ".claude", "projects", "-repo"), { recursive: true });
    const write = {
      type: "assistant",
      sessionId: "s1",
      cwd: "/repo",
      timestamp: "2026-12-02T00:00:00.000Z",
      message: { content: [{ type: "tool_use", name: "Write", input: { file_path: "/repo/plan.md", content: "x" } }] },
    };
    await writeFile(join(home, ".claude", "projects", "-repo", "s1.jsonl"), `${JSON.stringify(write)}\n`);
  });

  afterEach(async () => {
    await rm(home, { recursive: true, force: true });
  });

  async function openWork() {
    const app = createApp(home);
    await postFolder(app, "~/work");
    return app;
  }

  function link(app: ReturnType<typeof createApp>, body: unknown) {
    return app.request("/api/sessions/link", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  // 一覧にあるファイルについて、そのファイルを書いたセッションの候補を返す
  it("GET /api/sessions で、ファイルを書いたセッションの候補を返す", async () => {
    const app = await openWork();

    const res = await app.request(`/api/sessions?path=${encodeURIComponent(plan)}`);

    expect(await res.json()).toEqual({
      linked: null,
      candidates: [
        { agent: "claude", sessionId: "s1", cwd: "/repo", lastMentionedAt: "2026-12-02T00:00:00.000Z", wrote: true },
      ],
    });
  });

  it("GET /api/sessions は、一覧にないファイルを 404 にする", async () => {
    const app = await openWork();

    const res = await app.request(`/api/sessions?path=${encodeURIComponent(join(home, "other.md"))}`);

    expect(res.status).toBe(404);
  });

  // 選んだセッションを覚え、次からはつながった状態で返す
  it("PUT /api/sessions/link で選んだセッションを覚える", async () => {
    const app = await openWork();

    const res = await link(app, { path: plan, agent: "claude", sessionId: "s1" });

    expect(res.status).toBe(200);
    const body = await (await app.request(`/api/sessions?path=${encodeURIComponent(plan)}`)).json();
    expect(body.linked).toEqual({ agent: "claude", sessionId: "s1", cwd: "/repo" });
  });

  // あとでこのセッションの cwd でエージェントを動かすので、候補にないセッションや cwd は受け付けない
  it("候補にないセッションは 400 にする", async () => {
    const app = await openWork();

    const res = await link(app, { path: plan, agent: "claude", sessionId: "other", cwd: "/" });

    expect(res.status).toBe(400);
  });
});

describe("app の最近のセッション", () => {
  let home: string;

  beforeEach(async () => {
    home = await mkdtemp(join(tmpdir(), "sloqui-app-recent-"));
    await mkdir(join(home, ".claude", "projects", "-repo"), { recursive: true });
    const lines = [
      { type: "user", sessionId: "s1", cwd: "/repo", message: { content: "slop dump を作って" } },
      { type: "assistant", sessionId: "s1", cwd: "/repo", message: { content: [{ type: "text", text: "はい" }] } },
    ];
    await writeFile(
      join(home, ".claude", "projects", "-repo", "s1.jsonl"),
      `${lines.map((l) => JSON.stringify(l)).join("\n")}\n`,
    );
  });

  afterEach(async () => {
    await rm(home, { recursive: true, force: true });
  });

  // 記録から作った最近のセッションの一覧を返す
  it("GET /api/sessions/recent で、最近のセッションを返す", async () => {
    const res = await createApp(home).request("/api/sessions/recent");

    expect(res.status).toBe(200);
    const body = (await res.json()) as { sessions: { agent: string; sessionId: string; firstPrompt: string }[] };
    expect(body.sessions.map((s) => [s.agent, s.sessionId, s.firstPrompt])).toEqual([
      ["claude", "s1", "slop dump を作って"],
    ]);
  });

  // 選んだセッションの指示と応答を返す
  it("GET /api/sessions/preview で、セッションの指示と応答を返す", async () => {
    const res = await createApp(home).request("/api/sessions/preview?agent=claude&sessionId=s1");

    expect(res.status).toBe(200);
    const body = (await res.json()) as { cwd: string; head: { role: string; text: string }[]; omitted: boolean };
    expect(body.cwd).toBe("/repo");
    expect(body.head.map((t) => [t.role, t.text])).toEqual([
      ["user", "slop dump を作って"],
      ["assistant", "はい"],
    ]);
    expect(body.omitted).toBe(false);
  });

  // 記録にないセッション・エージェントの違い・フォルダの外を指す ID は 404 にする
  it.each([
    "agent=claude&sessionId=none",
    "agent=codex&sessionId=s1",
    "agent=other&sessionId=s1",
    `agent=claude&sessionId=${encodeURIComponent("../-repo/s1")}`,
  ])("%s は 404 にする", async (query) => {
    const res = await createApp(home).request(`/api/sessions/preview?${query}`);

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "そのセッションの記録が見つかりません" });
  });

  // query の語が記録に出てこないセッションは返さない
  it("query の語が出てこなければ空を返す", async () => {
    const res = await createApp(home).request(`/api/sessions/recent?query=${encodeURIComponent("出てこない語")}`);

    expect(await res.json()).toEqual({ sessions: [], months: [], nextBefore: null });
  });

  // month でセッションを始めた月に絞り、応答にセッションを始めた月の一覧を載せる
  it("GET /api/sessions/recent で、始めた月に絞り、始めた月の一覧を返す", async () => {
    const timestamp = new Date(2026, 11, 18, 9, 0).toISOString();
    await writeFile(
      join(home, ".claude", "projects", "-repo", "s1.jsonl"),
      `${JSON.stringify({ type: "user", sessionId: "s1", cwd: "/repo", timestamp, message: { content: "指示" } })}\n`,
    );

    const res = await createApp(home).request("/api/sessions/recent?month=2026-12");

    const body = (await res.json()) as { sessions: { sessionId: string }[]; months: string[] };
    expect(body.sessions.map((s) => s.sessionId)).toEqual(["s1"]);
    expect(body.months).toEqual(["2026-12"]);
  });

  // before を渡すと、その日時より古いものから返す
  it("GET /api/sessions/recent で、before より古いものを返す", async () => {
    const old = await createApp(home).request(
      `/api/sessions/recent?before=${encodeURIComponent("2000-01-01T00:00:00Z")}`,
    );
    const now = await createApp(home).request(
      `/api/sessions/recent?before=${encodeURIComponent("2999-01-01T00:00:00Z")}`,
    );

    expect(await old.json()).toMatchObject({ sessions: [], nextBefore: null });
    expect(((await now.json()) as { sessions: { sessionId: string }[] }).sessions.map((s) => s.sessionId)).toEqual([
      "s1",
    ]);
  });

  // 日時として読めない before は 400 にする
  it("日時として読めない before は 400 にする", async () => {
    const res = await createApp(home).request("/api/sessions/recent?before=abc");

    expect(res.status).toBe(400);
  });

  // YYYY-MM の形でない month は 400 にする
  it.each(["2026-1", "2026-13", "202612", "2026-12-01"])("month=%s は 400 にする", async (month) => {
    const res = await createApp(home).request(`/api/sessions/recent?month=${month}`);

    expect(res.status).toBe(400);
  });
});

describe("app の slop dump", () => {
  let home: string;
  let work: string;
  let log: string;
  let repo: string;
  const at = new Date(2026, 11, 18, 9, 5);
  const dumpName = "slop-dump-claude-s1-20261218-0905.md";

  beforeEach(async () => {
    home = await mkdtemp(join(tmpdir(), "sloqui-app-dump-"));
    work = join(home, "work");
    await mkdir(join(work, "notes"), { recursive: true });
    await mkdir(join(home, "outside"));
    // セッションの cwd は、実際にあるフォルダにする
    repo = join(home, "repo");
    await mkdir(repo);
    await mkdir(join(home, ".claude", "projects", "-repo"), { recursive: true });
    log = join(home, ".claude", "projects", "-repo", "s1.jsonl");
    await writeFile(
      log,
      `${JSON.stringify({ type: "user", sessionId: "s1", cwd: repo, message: { content: "作業" } })}\n`,
    );
  });

  afterEach(async () => {
    await rm(home, { recursive: true, force: true });
  });

  // 聞かれた内容を覚える Slopper。書いてよいファイルを渡されたらそこに本文を書き、なければ本文を返事にする
  function recordingSlopper() {
    const calls: { session: unknown; prompt: string; options?: unknown }[] = [];
    const slopper: Slopper = {
      ask: async (session, prompt, options) => {
        calls.push({ session, prompt, ...(options && { options }) });
        if (options?.writableFile) {
          await writeFile(options.writableFile, "# 引き継ぎ\n");
          return { reply: "書きました", sessionId: session.forkedSessionId ?? "forked-1" };
        }
        return { reply: "# 引き継ぎ\n", sessionId: session.forkedSessionId ?? "forked-1" };
      },
    };
    return { calls, sloppers: { claude: slopper, codex: slopper } };
  }

  async function openedApp(sloppers?: Record<"claude" | "codex", Slopper>) {
    const app = createApp(home, sloppers, () => at);
    await postFolder(app, "~/work");
    return app;
  }

  function dump(app: ReturnType<typeof createApp>, body: unknown) {
    return app.request("/api/dump", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  // Claude Code には、元のセッションを fork して dump 先の 1 ファイルに引き継ぎを書いてもらい、先頭に元の情報を付ける。
  // 返事は会話のルール（フック）で短くされることがあるので、本文は返事ではなくファイルから取る
  it("POST /api/dump で、Claude Code に dump 先のファイルへ書いてもらい path を返す", async () => {
    const { calls, sloppers } = recordingSlopper();
    const app = await openedApp(sloppers);
    const path = join(work, dumpName);

    const res = await dump(app, { agent: "claude", sessionId: "s1", dir: "~/work" });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ path });
    expect(calls).toEqual([
      { session: { sessionId: "s1", cwd: repo }, prompt: dumpFilePrompt(path), options: { writableFile: path } },
    ]);
    expect(await readFile(path, "utf8")).toBe(
      `> slop dump：claude のセッション s1（cwd: ${repo}）から 2026-12-18 09:05 に作成\n\n# 引き継ぎ\n`,
    );
  });

  // Codex は読み取り専用で動かすので、返事の本文をサーバーが保存する
  it("Codex では、返事の本文をサーバーが保存する", async () => {
    const api = join(home, "api");
    await mkdir(api);
    await mkdir(join(home, ".codex", "sessions", "2026"), { recursive: true });
    await writeFile(
      join(home, ".codex", "sessions", "2026", "rollout-c1.jsonl"),
      `${JSON.stringify({ type: "session_meta", payload: { id: "c1", cwd: api } })}\n`,
    );
    const { calls, sloppers } = recordingSlopper();
    const app = await openedApp(sloppers);
    const path = join(work, "slop-dump-codex-c1-20261218-0905.md");

    const res = await dump(app, { agent: "codex", sessionId: "c1", dir: "~/work" });

    expect(await res.json()).toEqual({ path });
    expect(calls).toEqual([{ session: { sessionId: "c1", cwd: api }, prompt: DUMP_PROMPT }]);
    expect(await readFile(path, "utf8")).toBe(
      `> slop dump：codex のセッション c1（cwd: ${api}）から 2026-12-18 09:05 に作成\n\n# 引き継ぎ\n`,
    );
  });

  // セッションを動かしていたフォルダ（cwd）が消えていたら、別のフォルダで動かしてよいかを先に確かめてもらう
  it("cwd が無いセッションは、確認がまだなら CLI を動かさず、409 で動かすフォルダを返す", async () => {
    await rm(repo, { recursive: true });
    const { calls, sloppers } = recordingSlopper();
    const app = await openedApp(sloppers);

    const res = await dump(app, { agent: "claude", sessionId: "s1", dir: "~/work" });

    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      error: `セッションを動かしていたフォルダがありません: ${repo}`,
      confirmCwd: join(home, "data", "orphan-cwd"),
    });
    expect(calls).toEqual([]);
    expect(await readdir(work)).toEqual(["notes"]);
  });

  // 確かめてもらったあとは、代わりのフォルダを作ってそこで動かす。続きの会話も同じフォルダで動かせるよう、保存する cwd も変える。
  // 元をたどれるよう、ファイルの先頭には元の cwd を残す
  it("cwd が無いセッションは、確認済みなら代わりのフォルダで動かし、そのフォルダを保存する", async () => {
    await rm(repo, { recursive: true });
    const orphanCwd = join(home, "data", "orphan-cwd");
    const { calls, sloppers } = recordingSlopper();
    const app = await openedApp(sloppers);
    const path = join(work, dumpName);

    const res = await dump(app, { agent: "claude", sessionId: "s1", dir: "~/work", runInOrphanCwd: true });
    // 書かれたファイルを一覧に読み込んでから、選んであるセッションを取る
    await app.request("/api/folder");
    const sessions = await (await app.request(`/api/sessions?path=${encodeURIComponent(path)}`)).json();

    expect(await res.json()).toEqual({ path });
    expect(calls[0]?.session).toEqual({ sessionId: "s1", cwd: orphanCwd });
    expect((await stat(orphanCwd)).isDirectory()).toBe(true);
    expect(sessions.linked).toEqual({ agent: "claude", sessionId: "s1", cwd: orphanCwd, forkedSessionId: "forked-1" });
    expect(await readFile(path, "utf8")).toBe(
      `> slop dump：claude のセッション s1（cwd: ${repo}）から 2026-12-18 09:05 に作成\n\n# 引き継ぎ\n`,
    );
  });

  // 代わりのフォルダを使うのは cwd が消えているときだけ
  it("cwd があるセッションは、確認済みと送られても元の cwd で動かす", async () => {
    const { calls, sloppers } = recordingSlopper();
    const app = await openedApp(sloppers);

    await dump(app, { agent: "claude", sessionId: "s1", dir: "~/work", runInOrphanCwd: true });

    expect(calls[0]?.session).toEqual({ sessionId: "s1", cwd: repo });
  });

  // 設定で決めた環境変数を足して CLI を動かす（どのガードを外すかはユーザーのフックが決める）
  it("設定の環境変数を足して slop dump する", async () => {
    const { calls, sloppers } = recordingSlopper();
    const app = await openedApp(sloppers);
    await app.request("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dump: { env: { SLOP_DUMP: "1" } } }),
    });

    await dump(app, { agent: "claude", sessionId: "s1", dir: "~/work" });

    expect(calls[0]?.options).toEqual({ writableFile: join(work, dumpName), env: { SLOP_DUMP: "1" } });
  });

  // Claude Code がファイルを書かずに終わったら、失敗にして対応も残さない
  it("Claude Code がファイルを書かなかったら 502 にする", async () => {
    const silent: Slopper = { ask: async () => ({ reply: "書けませんでした", sessionId: "forked-1" }) };
    const app = await openedApp({ claude: silent, codex: silent });

    const res = await dump(app, { agent: "claude", sessionId: "s1", dir: "~/work" });
    const sessions = await (await app.request(`/api/sessions?path=${encodeURIComponent(join(work, dumpName))}`)).json();

    expect(res.status).toBe(502);
    expect(await readdir(work)).toEqual(["notes"]);
    expect(sessions).toMatchObject({ error: "ファイルが見つかりません" });
  });

  // ファイルを書いたあとで CLI が失敗で終わったら、書きかけのファイルを消す
  it("書いたあとに失敗したら、ファイルを残さない", async () => {
    const halfway: Slopper = {
      ask: async (_session, _prompt, options) => {
        await writeFile(options?.writableFile ?? "", "書きかけ");
        throw new Error("タイムアウトしました");
      },
    };
    const app = await openedApp({ claude: halfway, codex: halfway });

    const res = await dump(app, { agent: "claude", sessionId: "s1", dir: "~/work" });

    expect(res.status).toBe(502);
    expect(await readdir(work)).toEqual(["notes"]);
  });

  // 保存した md は一覧に出て、元のセッションと fork 先が対応として残る
  it("保存した md は一覧に出て、元のセッションが話し相手になっている", async () => {
    const app = await openedApp(recordingSlopper().sloppers);
    await dump(app, { agent: "claude", sessionId: "s1", dir: join(work, "notes") });
    const path = join(work, "notes", dumpName);

    const folder = (await (await app.request("/api/folder")).json()) as { docs: { path: string }[] };
    const sessions = (await (await app.request(`/api/sessions?path=${encodeURIComponent(path)}`)).json()) as {
      linked: unknown;
    };

    expect(folder.docs.map((d) => d.path)).toContain(path);
    expect(sessions.linked).toEqual({ agent: "claude", sessionId: "s1", cwd: repo, forkedSessionId: "forked-1" });
  });

  // slop dump について聞くと、slop dump を書いた fork 先で会話が続く
  it("保存した md に聞くと、fork 先のセッションで続ける", async () => {
    const { calls, sloppers } = recordingSlopper();
    const app = await openedApp(sloppers);
    await dump(app, { agent: "claude", sessionId: "s1", dir: "~/work" });
    await app.request("/api/folder");

    await app.request("/api/slopper/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path: join(work, dumpName), prompt: "続き" }),
    });

    expect(calls[1]?.session).toEqual({ sessionId: "s1", cwd: repo, forkedSessionId: "forked-1" });
  });

  // 一覧にないセッション・フォルダの外・実在しないフォルダは 400 にし、CLI を動かさない
  it.each([
    ["一覧にないセッション", { agent: "claude", sessionId: "nope", dir: "~/work" }],
    ["エージェントの違い", { agent: "codex", sessionId: "s1", dir: "~/work" }],
    ["開いているフォルダの外", { agent: "claude", sessionId: "s1", dir: "~/outside" }],
    ["実在しないフォルダ", { agent: "claude", sessionId: "s1", dir: "~/work/none" }],
  ])("%sは 400 にして CLI を動かさない", async (_label, body) => {
    const { calls, sloppers } = recordingSlopper();
    const app = await openedApp(sloppers);

    const res = await dump(app, body);

    expect(res.status).toBe(400);
    expect(calls).toEqual([]);
  });

  // 同じ名前のファイルがあれば上書きしない
  it("同じ名前のファイルがあれば上書きせず 409 にする", async () => {
    await writeFile(join(work, dumpName), "前からある");
    const { calls, sloppers } = recordingSlopper();
    const app = await openedApp(sloppers);

    const res = await dump(app, { agent: "claude", sessionId: "s1", dir: "~/work" });

    expect(res.status).toBe(409);
    expect(calls).toEqual([]);
    expect(await readFile(join(work, dumpName), "utf8")).toBe("前からある");
  });

  // Slopper が失敗したら、ファイルも対応も残さず、元の記録も変えない
  it("Slopper が失敗したら 502 にし、ファイルも対応も残さない", async () => {
    const before = (await stat(log)).mtimeMs;
    const failing: Slopper = {
      ask: async () => {
        throw new Error("タイムアウトしました");
      },
    };
    const app = await openedApp({ claude: failing, codex: failing });

    const res = await dump(app, { agent: "claude", sessionId: "s1", dir: "~/work" });

    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: "タイムアウトしました" });
    expect(await readdir(work)).toEqual(["notes"]);
    expect((await stat(log)).mtimeMs).toBe(before);
  });
});

describe("app の設定", () => {
  let home: string;

  beforeEach(async () => {
    home = await mkdtemp(join(tmpdir(), "sloqui-app-settings-"));
  });

  afterEach(async () => {
    await rm(home, { recursive: true, force: true });
  });

  function put(app: ReturnType<typeof createApp>, body: unknown) {
    return app.request("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  // 保存していなければ初期値を返す
  it("GET /api/settings で、保存がなければ初期値を返す", async () => {
    const res = await createApp(home).request("/api/settings");

    expect(await res.json()).toEqual({ dump: { env: {} } });
  });

  // 保存した設定を、次に読んだときにも返す
  it("PUT /api/settings で保存し、GET で同じ設定を返す", async () => {
    const app = createApp(home);

    const res = await put(app, { dump: { env: { SLOP_DUMP: "1" } } });

    expect(await res.json()).toEqual({ dump: { env: { SLOP_DUMP: "1" } } });
    expect(await (await app.request("/api/settings")).json()).toEqual({ dump: { env: { SLOP_DUMP: "1" } } });
  });

  // 受け付けない名前があれば 400 にして、保存しない
  it("受け付けない名前があれば 400 にして保存しない", async () => {
    const app = createApp(home);

    const res = await put(app, { dump: { env: { GITHUB_TOKEN: "x" } } });

    expect(res.status).toBe(400);
    expect(await (await app.request("/api/settings")).json()).toEqual({ dump: { env: {} } });
  });
});

describe("app の Slopper との会話", () => {
  let home: string;
  let plan: string;

  beforeEach(async () => {
    home = await mkdtemp(join(tmpdir(), "sloqui-app-ask-"));
    await mkdir(join(home, "work"));
    plan = join(home, "work", "plan.md");
    await writeFile(plan, "# 計画");
    await mkdir(join(home, ".claude", "projects", "-repo"), { recursive: true });
    const write = {
      type: "assistant",
      sessionId: "s1",
      cwd: "/repo",
      timestamp: "2026-12-02T00:00:00.000Z",
      message: { content: [{ type: "tool_use", name: "Write", input: { file_path: "/repo/plan.md", content: "x" } }] },
    };
    await writeFile(join(home, ".claude", "projects", "-repo", "s1.jsonl"), `${JSON.stringify(write)}\n`);
  });

  afterEach(async () => {
    await rm(home, { recursive: true, force: true });
  });

  function ask(app: ReturnType<typeof createApp>, prompt: string) {
    return app.request("/api/slopper/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path: plan, prompt }),
    });
  }

  async function linkedApp(sloppers?: Record<"claude" | "codex", Slopper>) {
    const app = createApp(home, sloppers);
    await postFolder(app, "~/work");
    await app.request("/api/sessions/link", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path: plan, agent: "claude", sessionId: "s1" }),
    });
    return app;
  }

  // 選んだセッションの Slopper に、答えるだけにしてもらう前置きを付けて聞き、返事を返す
  it("POST /api/slopper/ask で、選んだセッションに聞いた返事を返す", async () => {
    const app = await linkedApp();

    const res = await ask(app, "この行の意図は？");

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ reply: `返事：${withAnswerOnly("この行の意図は？")}` });
  });

  // 2 回目からは、1 回目で fork したセッションの続きとして聞く
  it("2 回目は、fork したセッションの続きとして聞く", async () => {
    const calls: unknown[] = [];
    const recording: Slopper = {
      ask: async (session) => {
        calls.push(session);
        return { reply: "ok", sessionId: "forked-1" };
      },
    };
    const app = await linkedApp({ claude: recording, codex: recording });

    await ask(app, "一つ目");
    await ask(app, "二つ目");

    expect(calls).toEqual([
      { sessionId: "s1", cwd: "/repo" },
      { sessionId: "s1", cwd: "/repo", forkedSessionId: "forked-1" },
    ]);
  });

  // まだ話し相手を選んでいなければ、聞けない
  it("セッションを選んでいなければ 400 にする", async () => {
    const app = createApp(home);
    await postFolder(app, "~/work");

    const res = await ask(app, "質問");

    expect(res.status).toBe(400);
  });

  // CLI が失敗したら、理由を画面に出せるよう 502 で返す
  it("Slopper が失敗したら 502 で理由を返す", async () => {
    const failing: Slopper = {
      ask: async () => {
        throw new Error("タイムアウトしました");
      },
    };
    const app = await linkedApp({ claude: failing, codex: failing });

    const res = await ask(app, "質問");

    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: "タイムアウトしました" });
  });
});

describe("comments", () => {
  let home: string;
  let plan: string;

  beforeEach(async () => {
    home = await mkdtemp(join(tmpdir(), "sloqui-comments-"));
    await mkdir(join(home, "work"));
    plan = join(home, "work", "plan.md");
    await writeFile(plan, "# 計画");
    await writeFile(join(home, "secret.md"), "見せない");
  });

  afterEach(async () => {
    await rm(home, { recursive: true, force: true });
  });

  function comment(absolutePath: string) {
    return {
      id: 1,
      path: "plan.md",
      absolutePath,
      line: 1,
      endLine: 1,
      text: "# 計画",
      body: "なぜ？",
      messages: [
        { from: "you", text: "なぜ？" },
        { from: "slopper", text: "理由は…" },
      ],
    };
  }

  function put(app: ReturnType<typeof createApp>, body: unknown) {
    return app.request("/api/comments", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  // 保存したコメントと会話を、画面を読み込み直したときに返す
  it("PUT /api/comments で保存したものを GET /api/comments で返す", async () => {
    const app = createApp(home);
    await postFolder(app, "~/work");
    await put(app, { comments: [comment(plan)] });

    // 画面と同じく、読み込み直したらフォルダを開いてからコメントを取る
    const reloaded = createApp(home);
    await reloaded.request("/api/folder");
    const res = await reloaded.request("/api/comments");

    expect(await res.json()).toEqual({ comments: [comment(plan)] });
  });

  // 一覧にないファイルへのコメントは、保存先に書き込ませない
  it("一覧にないファイルへのコメントは保存しない", async () => {
    const app = createApp(home);
    await postFolder(app, "~/work");
    await put(app, { comments: [comment(plan), comment(join(home, "secret.md"))] });

    const body = await (await app.request("/api/comments")).json();

    expect(body).toEqual({ comments: [comment(plan)] });
  });

  // 形の違う値は 400 にして、保存してあるものを壊さない
  it("形が違えば 400 にする", async () => {
    const app = createApp(home);
    await postFolder(app, "~/work");

    const res = await put(app, { comments: [{ id: "x" }] });

    expect(res.status).toBe(400);
  });
});
