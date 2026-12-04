import { describe, expect, it } from "vitest";
import { commentsFor } from "./commentsFor";

const comments = [
  { id: 1, absolutePath: "/work/a.md" },
  { id: 2, absolutePath: "/work/b.md" },
  { id: 3, absolutePath: "/work/a.md" },
];

describe("commentsFor", () => {
  // 選んでいるファイルと関係ないコメントや会話は出さない
  it("選んでいるファイルのコメントだけを返す", () => {
    expect(commentsFor(comments, "/work/a.md").map((c) => c.id)).toEqual([1, 3]);
  });

  // ファイルを選んでいなければ、どのコメントも出さない
  it("ファイルを選んでいなければ空を返す", () => {
    expect(commentsFor(comments, undefined)).toEqual([]);
  });
});
