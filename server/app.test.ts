import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp as createRawApp } from "./app";
import { JsonFolderStore } from "./store/folderStore";

// 画面からのリクエストと同じく、同じ origin から送ったことを示すヘッダーを付けて呼ぶ
function createApp(home: string) {
  const app = createRawApp({ home, folderStore: new JsonFolderStore(join(home, "data", "folder.json")) });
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
