import { describe, expect, it } from "vitest";
import { groupDocs } from "./groupDocs";

const docs = [
  { path: "design/adr-001.md", text: "ADR 認証方式の決定 背景 決定 結果" },
  { path: "notes/2026-12/adr-cache.html", text: "ADR キャッシュ方式の決定 背景 決定 結果" },
  { path: "work/schedule.md", text: "配信 イベント 作業予定 準備" },
  { path: "work/memo.md", text: "買い物 牛乳 たまご" },
];

describe("groupDocs", () => {
  // 語の重なりが大きい文書を 1 つのグループにし、似た文書のない文書はグループにしない
  it("語が似ている文書だけをまとめる", () => {
    const groups = groupDocs(docs);

    expect(groups.map((g) => g.paths)).toEqual([["design/adr-001.md", "notes/2026-12/adr-cache.html"]]);
  });

  // グループの名前は、AI の作文ではなく、まとめた文書に共通する語にする
  it("グループに共通する語を出す", () => {
    const [group] = groupDocs(docs);

    expect(group.terms).toEqual(expect.arrayContaining(["adr", "決定", "背景", "結果"]));
    expect(group.terms).not.toContain("認証");
  });

  // 似た文書が別々のフォルダにあることを、整理し直す手がかりとして出す
  it("グループの文書が入っているフォルダを出す", () => {
    const [group] = groupDocs(docs);

    expect(group.folders).toEqual(["design", "notes/2026-12"]);
  });

  // 大きなグループから見られるよう、件数の多い順に並べる
  it("件数の多いグループから並べる", () => {
    const groups = groupDocs([
      { path: "a.md", text: "配信 予定 準備" },
      { path: "b.md", text: "配信 予定 準備" },
      { path: "c.md", text: "adr 決定 背景" },
      { path: "d.md", text: "adr 決定 背景" },
      { path: "e.md", text: "adr 決定 背景" },
    ]);

    expect(groups.map((g) => g.paths.length)).toEqual([3, 2]);
  });
});
