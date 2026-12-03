import { readFile, stat } from "node:fs/promises";
import { resolve } from "node:path";
import { Hono } from "hono";
import { csrf } from "hono/csrf";
import { completeDir } from "./folder/completeDir";
import { expandHome } from "./folder/expandHome";
import { type DocMeta, scanFolder } from "./folder/scanFolder";
import type { JsonFolderStore } from "./store/folderStore";

export type AppDeps = {
  home: string;
  folderStore: Pick<JsonFolderStore, "get" | "set">;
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

  return app;
}
