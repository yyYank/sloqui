import { mkdir, readFile, realpath, rm, stat, writeFile } from "node:fs/promises";
import { basename, isAbsolute, join, relative, resolve } from "node:path";
import { Hono } from "hono";
import { csrf } from "hono/csrf";
import { DUMP_PROMPT, dumpDocument, dumpFileName, dumpFilePrompt, saveDump } from "./dump/slopDump";
import { completeDir } from "./folder/completeDir";
import { expandHome } from "./folder/expandHome";
import { type DocMeta, scanFolder } from "./folder/scanFolder";
import { listSessions, MONTH_PATTERN } from "./slopper/listSessions";
import { previewSession } from "./slopper/sessionPreview";
import { type Slopper, withAnswerOnly } from "./slopper/slopper";
import { type SlopperKind, type SlopperRoots, traceSloppers } from "./slopper/traceSloppers";
import { type JsonCommentStore, parseComments } from "./store/commentStore";
import type { JsonFolderStore } from "./store/folderStore";
import type { JsonSessionStore } from "./store/sessionStore";
import { type JsonSettingsStore, parseSettings } from "./store/settingsStore";

export type AppDeps = {
  home: string;
  folderStore: Pick<JsonFolderStore, "get" | "set">;
  sessionStore: Pick<JsonSessionStore, "get" | "set">;
  commentStore: Pick<JsonCommentStore, "get" | "set">;
  settingsStore: Pick<JsonSettingsStore, "get" | "set">;
  sessionRoots: SlopperRoots;
  sloppers: Record<SlopperKind, Slopper>;
  // セッションの cwd が消えていたときに、代わりに CLI を動かすフォルダ
  orphanCwd: string;
  // slop dump のファイル名と先頭に書く日時。テストで決めた日時にするため
  now?: () => Date;
};

export function createApp(deps: AppDeps) {
  const app = new Hono();
  // 選んだフォルダの中のファイルの meta。ファイルの中身はサーバーに持たない
  let docs: DocMeta[] = [];

  app.use(csrf());

  app.get("/api/health", (c) => c.json({ status: "ok" }));

  app.get("/api/complete", async (c) => {
    const candidates = await completeDir(c.req.query("input") ?? "", deps.home);
    return c.json({ candidates });
  });

  // AI が書き足したファイルも出るよう、呼ばれるたびに読み直す
  app.get("/api/folder", async (c) => {
    const folder = await deps.folderStore.get();
    // 保存していたフォルダが消されていても、エラーにせず空の一覧にする
    docs = folder ? await scanFolder(folder).catch(() => []) : [];
    return c.json({ folder, docs });
  });

  app.post("/api/folder", async (c) => {
    const body = await c.req.json<{ path?: unknown }>();
    if (typeof body.path !== "string") {
      return c.json({ error: "path を指定してください" }, 400);
    }
    const dir = resolve(expandHome(body.path, deps.home));
    const isDir = await stat(dir).then(
      (s) => s.isDirectory(),
      () => false,
    );
    if (!isDir) {
      return c.json({ error: `フォルダが見つかりません: ${body.path}` }, 400);
    }
    await deps.folderStore.set(dir);
    docs = await scanFolder(dir);
    return c.json({ folder: dir, docs });
  });

  // 任意のファイルを読み出す口にならないよう、一覧にあるファイルだけを返す
  app.get("/api/file", async (c) => {
    const path = c.req.query("path");
    if (!docs.some((doc) => doc.path === path) || !path) {
      return c.json({ error: "ファイルが見つかりません" }, 404);
    }
    return c.text(await readFile(path, "utf8"));
  });

  const isListed = (path: unknown): path is string => typeof path === "string" && docs.some((d) => d.path === path);

  // slop dump の元に選べる、最近のセッションと記録がある月を返す。
  // query があれば、その語が記録に出てくるものに絞る。month（YYYY-MM）があれば、その月に始めたものに絞る。
  // before（前の応答の nextBefore）があれば、その日時より古いものから続きを返す
  app.get("/api/sessions/recent", async (c) => {
    const month = c.req.query("month") || undefined;
    if (month && !MONTH_PATTERN.test(month)) {
      return c.json({ error: "month は YYYY-MM の形で渡してください" }, 400);
    }
    const beforeParam = c.req.query("before");
    const before = beforeParam ? new Date(beforeParam) : undefined;
    if (before && Number.isNaN(before.getTime())) {
      return c.json({ error: "before は日時の形で渡してください" }, 400);
    }
    return c.json(await listSessions(deps.sessionRoots, { query: c.req.query("query") || undefined, month, before }));
  });

  // slop dump の前に中身を確かめられるよう、選んだセッションの指示と応答を返す。記録の path は画面から受け取らない
  app.get("/api/sessions/preview", async (c) => {
    const agent = c.req.query("agent");
    const sessionId = c.req.query("sessionId") ?? "";
    const preview =
      agent === "claude" || agent === "codex" ? await previewSession(agent, sessionId, deps.sessionRoots) : null;
    if (!preview) {
      return c.json({ error: "そのセッションの記録が見つかりません" }, 404);
    }
    return c.json(preview);
  });

  // そのファイルを書いたセッションの候補と、選んであるセッションを返す
  app.get("/api/sessions", async (c) => {
    const path = c.req.query("path");
    if (!isListed(path)) {
      return c.json({ error: "ファイルが見つかりません" }, 404);
    }
    const [linked, candidates] = await Promise.all([
      deps.sessionStore.get(path),
      traceSloppers(basename(path), deps.sessionRoots),
    ]);
    return c.json({ linked, candidates });
  });

  // あとでこのセッションの cwd でエージェントを動かすので、cwd は画面から受け取らず、候補の中から取る
  app.put("/api/sessions/link", async (c) => {
    const body = await c.req.json<{ path?: unknown; agent?: unknown; sessionId?: unknown }>();
    if (!isListed(body.path)) {
      return c.json({ error: "ファイルが見つかりません" }, 404);
    }
    const candidates = await traceSloppers(basename(body.path), deps.sessionRoots);
    const chosen = candidates.find((s) => s.agent === body.agent && s.sessionId === body.sessionId);
    if (!chosen) {
      return c.json({ error: "そのセッションは候補にありません" }, 400);
    }
    const link = { agent: chosen.agent, sessionId: chosen.sessionId, cwd: chosen.cwd };
    await deps.sessionStore.set(body.path, link);
    return c.json({ linked: link });
  });

  // 一覧にあるファイルへのコメントと、Slopper との会話を返す
  app.get("/api/comments", async (c) => {
    return c.json({ comments: await deps.commentStore.get(docs.map((d) => d.path)) });
  });

  // 一覧にあるファイルの分を、画面のコメントで置き換える。一覧にないファイルへのコメントは捨てる
  app.put("/api/comments", async (c) => {
    const body = await c.req.json<{ comments?: unknown }>();
    const comments = parseComments(body.comments);
    if (!comments) {
      return c.json({ error: "コメントの形が違います" }, 400);
    }
    const paths = docs.map((d) => d.path);
    await deps.commentStore.set(paths, comments);
    return c.json({ comments: await deps.commentStore.get(paths) });
  });

  // ファイルに選んであるセッションの Slopper に聞く。どのセッション・cwd で動かすかは、画面からは受け取らない
  app.post("/api/slopper/ask", async (c) => {
    const body = await c.req.json<{ path?: unknown; prompt?: unknown }>();
    if (!isListed(body.path)) {
      return c.json({ error: "ファイルが見つかりません" }, 404);
    }
    if (typeof body.prompt !== "string" || !body.prompt.trim()) {
      return c.json({ error: "聞く内容を入れてください" }, 400);
    }
    const link = await deps.sessionStore.get(body.path);
    if (!link) {
      return c.json({ error: "話し相手のセッションを選んでください" }, 400);
    }
    try {
      const { reply, sessionId } = await deps.sloppers[link.agent].ask(
        {
          sessionId: link.sessionId,
          cwd: link.cwd,
          ...(link.forkedSessionId && { forkedSessionId: link.forkedSessionId }),
        },
        withAnswerOnly(body.prompt),
      );
      // 次からは fork した先で続けられるよう覚えておく
      await deps.sessionStore.set(body.path, { ...link, forkedSessionId: sessionId });
      return c.json({ reply });
    } catch (error) {
      // 失敗は画面に出すだけでなく、サーバーのログにも残す
      console.error("[sloqui] Slopper への問い合わせに失敗しました", error);
      return c.json({ error: error instanceof Error ? error.message : String(error) }, 502);
    }
  });

  app.get("/api/settings", async (c) => c.json(await deps.settingsStore.get()));

  // 受け付けない値があれば、何も保存しない
  app.put("/api/settings", async (c) => {
    const settings = parseSettings(await c.req.json().catch(() => null));
    if (!settings) {
      return c.json(
        {
          error:
            "環境変数の名前は英字・数字・_ だけにしてください（TOKEN・SECRET・KEY を含む名前と PATH・HOME は使えません）",
        },
        400,
      );
    }
    await deps.settingsStore.set(settings);
    return c.json(settings);
  });

  // 開いているフォルダかその下の、実在するフォルダだけを dump 先にする。それ以外は null
  const dumpDir = async (dir: unknown): Promise<string | null> => {
    const folder = await deps.folderStore.get();
    if (typeof dir !== "string" || !folder) {
      return null;
    }
    const target = resolve(expandHome(dir, deps.home));
    // シンボリックリンクでフォルダの外へ出られないよう、実体の path で比べる
    const [realFolder, realTarget] = await Promise.all([realpath(folder), realpath(target)]).catch(() => [null, null]);
    const isDir = await stat(target).then(
      (s) => s.isDirectory(),
      () => false,
    );
    if (!realFolder || !realTarget || !isDir) {
      return null;
    }
    const rel = relative(realFolder, realTarget);
    return rel.startsWith("..") || isAbsolute(rel) ? null : target;
  };

  // 過去のセッションに引き継ぎの文書（slop dump）を書いてもらい、md として保存する。
  // どのセッション・cwd で動かすかは画面から受け取らず、記録から見つけたセッションの中から取る
  app.post("/api/dump", async (c) => {
    const body = await c.req.json<{
      agent?: unknown;
      sessionId?: unknown;
      dir?: unknown;
      runInOrphanCwd?: unknown;
    }>();
    const dir = await dumpDir(body.dir);
    if (!dir) {
      return c.json({ error: "dump 先は、開いているフォルダかその下のフォルダにしてください" }, 400);
    }
    const { sessions } =
      typeof body.sessionId === "string"
        ? await listSessions(deps.sessionRoots, { query: body.sessionId })
        : { sessions: [] };
    const source = sessions.find((s) => s.agent === body.agent && s.sessionId === body.sessionId);
    if (!source) {
      return c.json({ error: "そのセッションは一覧にありません" }, 400);
    }
    // セッションを動かしていたフォルダが消えていると、CLI を起動できない。別のフォルダで動かしてよいかを先に確かめてもらう
    const cwdExists = await stat(source.cwd).then(
      (s) => s.isDirectory(),
      () => false,
    );
    if (!cwdExists && body.runInOrphanCwd !== true) {
      return c.json(
        { error: `セッションを動かしていたフォルダがありません: ${source.cwd}`, confirmCwd: deps.orphanCwd },
        409,
      );
    }
    // 代わりのフォルダを使うのは、cwd が消えているときだけ
    const cwd = cwdExists ? source.cwd : deps.orphanCwd;
    const at = deps.now?.() ?? new Date();
    const path = join(dir, dumpFileName(source.agent, source.sessionId, at));
    // 先に確かめて、上書きになるときは CLI を動かさない
    if (
      await stat(path).then(
        () => true,
        () => false,
      )
    ) {
      return c.json({ error: `同じ名前のファイルがあります: ${basename(path)}` }, 409);
    }
    // Claude Code の返事は会話のルール（フック）で短くされることがあるので、dump 先の 1 ファイルに書いてもらう。
    // Codex は読み取り専用で動かすので、返事の本文をサーバーが保存する
    const writesFile = source.agent === "claude";
    // 設定で決めた環境変数を足して動かす。どのガードを外すかは、ユーザーのフックの側で決める
    const { env } = (await deps.settingsStore.get()).dump;
    const options = {
      ...(writesFile && { writableFile: path }),
      ...(Object.keys(env).length > 0 && { env }),
    };
    try {
      if (!cwdExists) {
        await mkdir(cwd, { recursive: true });
      }
      // 元の作業セッションには書き込まないよう、fork して頼む
      const { reply, sessionId: forkedSessionId } = await deps.sloppers[source.agent].ask(
        { sessionId: source.sessionId, cwd },
        writesFile ? dumpFilePrompt(path) : DUMP_PROMPT,
        ...(Object.keys(options).length > 0 ? [options] : []),
      );
      if (writesFile) {
        const written = await readFile(path, "utf8").catch(() => null);
        if (written === null) {
          throw new Error(`slop dump のファイルが書かれませんでした。返事: ${reply}`);
        }
        // 元をたどれるよう、先頭の 1 行はサーバーが付ける
        await writeFile(path, dumpDocument(source, at, written));
      } else if (!(await saveDump(path, dumpDocument(source, at, reply)))) {
        return c.json({ error: `同じ名前のファイルがあります: ${basename(path)}` }, 409);
      }
      // 続きの会話は、slop dump を書いた文脈が残る fork 先でする。動かすフォルダも、いま動かしたフォルダにする
      await deps.sessionStore.set(path, {
        agent: source.agent,
        sessionId: source.sessionId,
        cwd,
        forkedSessionId,
      });
      return c.json({ path });
    } catch (error) {
      // 書きかけのファイルを残さない。先に同じ名前がないことを確かめているので、消すのはこの dump で書いたものだけ
      if (writesFile) {
        await rm(path, { force: true });
      }
      // 失敗は画面に出すだけでなく、サーバーのログにも残す
      console.error("[sloqui] slop dump に失敗しました", error);
      return c.json({ error: error instanceof Error ? error.message : String(error) }, 502);
    }
  });

  return app;
}
