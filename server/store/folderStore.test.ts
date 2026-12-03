import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { JsonFolderStore } from "./folderStore";

describe("JsonFolderStore", () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "sloqui-store-"));
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  // まだ一度もフォルダを開いていなければ、何も返さない
  it("保存がなければ null を返す", async () => {
    expect(await new JsonFolderStore(join(dir, "folder.json")).get()).toBeNull();
  });

  // サーバーを再起動しても（別のインスタンスでも）同じフォルダを読める
  it("保存したフォルダを、作り直したストアからも読める", async () => {
    const file = join(dir, "folder.json");
    await new JsonFolderStore(file).set("/Users/me/Desktop/work");

    expect(await new JsonFolderStore(file).get()).toBe("/Users/me/Desktop/work");
  });

  // 書き込みの途中を読まれないよう一時ファイルを rename するので、一時ファイルは残らない
  it("書き終えたあとに一時ファイルを残さない", async () => {
    await new JsonFolderStore(join(dir, "folder.json")).set("/a");

    expect(await readdir(dir)).toEqual(["folder.json"]);
  });
});
