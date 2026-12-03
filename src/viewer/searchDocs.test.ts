import { describe, expect, it } from "vitest";
import { searchDocs } from "./searchDocs";

const docs = [
  { path: "work/2026-12-02/event-history.html", text: "配信実績一覧\n2026-11 の配信\nCloudWatch の値" },
  { path: "work/2026-12-02/event-schedule.html", text: "配信イベント作業予定\n準備" },
  { path: "work/2026-12-01/memo.html", text: "メモ" },
];

describe("searchDocs", () => {
  // 何も入れていなければ、すべてのファイルをそのまま出す
  it("どちらも空なら全件をヒットなしで返す", () => {
    const results = searchDocs(docs, { path: "", keyword: "" });

    expect(results).toEqual(docs.map((d) => ({ path: d.path, hits: [] })));
  });

  // ファイル名だけでなく、フォルダ名を含む path の一部でも絞り込める
  it("path の部分一致で絞り込む（大文字小文字を区別しない）", () => {
    expect(searchDocs(docs, { path: "SCHEDULE", keyword: "" }).map((r) => r.path)).toEqual([
      "work/2026-12-02/event-schedule.html",
    ]);
    expect(searchDocs(docs, { path: "12-01", keyword: "" }).map((r) => r.path)).toEqual(["work/2026-12-01/memo.html"]);
  });

  // 中身にキーワードがあるファイルだけを残し、ヒットした行を行番号つきで返す
  it("キーワードを含む行を返し、含まないファイルは除く", () => {
    const results = searchDocs(docs, { path: "", keyword: "配信" });

    expect(results).toEqual([
      {
        path: "work/2026-12-02/event-history.html",
        hits: [
          { lineNumber: 1, line: "配信実績一覧" },
          { lineNumber: 2, line: "2026-11 の配信" },
        ],
      },
      { path: "work/2026-12-02/event-schedule.html", hits: [{ lineNumber: 1, line: "配信イベント作業予定" }] },
    ]);
  });

  it("キーワードも大文字小文字を区別しない", () => {
    const results = searchDocs(docs, { path: "", keyword: "cloudwatch" });

    expect(results.map((r) => r.hits)).toEqual([[{ lineNumber: 3, line: "CloudWatch の値" }]]);
  });

  // 両方入れたときは、両方に当てはまるものだけ
  it("path とキーワードの両方に当てはまるものだけを返す", () => {
    const results = searchDocs(docs, { path: "schedule", keyword: "配信" });

    expect(results.map((r) => r.path)).toEqual(["work/2026-12-02/event-schedule.html"]);
  });

  // 空白だけの入力は、何も入れていないのと同じに扱う
  it("空白だけの入力は条件にしない", () => {
    expect(searchDocs(docs, { path: "  ", keyword: " " })).toHaveLength(3);
  });
});
