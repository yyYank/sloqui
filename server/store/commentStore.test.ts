import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { JsonCommentStore, parseComments, type SavedComment } from "./commentStore";

function comment(id: number, absolutePath: string, messages: SavedComment["messages"] = []): SavedComment {
  return { id, path: "plan.md", absolutePath, line: 1, endLine: 1, text: "# 計画", body: `コメント${id}`, messages };
}

describe("JsonCommentStore", () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "sloqui-comment-store-"));
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  // まだ何も保存していなければ、コメントはない
  it("保存していなければ空を返す", async () => {
    expect(await new JsonCommentStore(join(dir, "comments.json")).get(["/a.md"])).toEqual([]);
  });

  // コメントと Slopper との会話を、サーバーを再起動しても読める
  it("コメントと会話を保存し、開き直しても読める", async () => {
    const file = join(dir, "comments.json");
    const saved = [
      comment(1, "/a.md", [
        { from: "you", text: "なぜ？" },
        { from: "slopper", text: "理由は…" },
      ]),
      comment(2, "/b.md"),
    ];
    await new JsonCommentStore(file).set(["/a.md", "/b.md"], saved);

    expect(await new JsonCommentStore(file).get(["/a.md", "/b.md"])).toEqual(saved);
  });

  // 開いているフォルダのファイル分だけを置き換え、別のフォルダのコメントは残す
  it("渡したファイルの分だけを置き換える", async () => {
    const store = new JsonCommentStore(join(dir, "comments.json"));
    await store.set(["/other/x.md"], [comment(1, "/other/x.md")]);

    await store.set(["/a.md"], [comment(2, "/a.md"), comment(3, "/elsewhere.md")]);

    expect(await store.get(["/other/x.md", "/a.md", "/elsewhere.md"])).toEqual([
      comment(1, "/other/x.md"),
      comment(2, "/a.md"),
    ]);
  });

  // 消したコメントは、保存し直すと残らない
  it("空で保存すると、そのファイルのコメントを消す", async () => {
    const store = new JsonCommentStore(join(dir, "comments.json"));
    await store.set(["/a.md"], [comment(1, "/a.md")]);

    await store.set(["/a.md"], []);

    expect(await store.get(["/a.md"])).toEqual([]);
  });
});

describe("parseComments", () => {
  // 画面から来た値は、決まった形のものだけを受け取り、余計な項目は保存しない
  it("決まった項目だけを取り出す", () => {
    const value = [{ ...comment(1, "/a.md", [{ from: "you", text: "なぜ？" }]), thread: { pending: true } }];

    expect(parseComments(value)).toEqual([comment(1, "/a.md", [{ from: "you", text: "なぜ？" }])]);
  });

  // 形の違う値は、保存せずに断る
  it("形が違えば null を返す", () => {
    expect(parseComments({})).toBeNull();
    expect(parseComments([{ id: "1" }])).toBeNull();
    expect(parseComments([{ ...comment(1, "/a.md"), messages: [{ from: "ai", text: "x" }] }])).toBeNull();
  });
});
