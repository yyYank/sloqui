import { describe, expect, it } from "vitest";
import { buildPrompt } from "./buildPrompt";

describe("buildPrompt", () => {
  // どのファイルの何行目の話かを先頭に書き、その下にコメントを続ける
  it("1 行についてのコメントを path:行番号 の形にする", () => {
    const prompt = buildPrompt([
      { path: "/Users/me/work/file.md", line: 30, endLine: 30, body: "xxxはbbbでcccだと思うよ。" },
    ]);

    expect(prompt).toBe("/Users/me/work/file.md:30 この30行目について\nxxxはbbbでcccだと思うよ。");
  });

  // 段落や表のように複数行にまたがるときは、範囲で書く
  it("複数行にまたがるときは範囲で書く", () => {
    const prompt = buildPrompt([{ path: "/a.md", line: 3, endLine: 5, body: "直して" }]);

    expect(prompt).toBe("/a.md:3-5 この3〜5行目について\n直して");
  });

  // 複数のコメントは、ファイルと行の順に並べ、空行で区切る
  it("複数のコメントをファイルと行の順に並べる", () => {
    const prompt = buildPrompt([
      { path: "/b.md", line: 1, endLine: 1, body: "三つ目" },
      { path: "/a.md", line: 10, endLine: 10, body: "二つ目" },
      { path: "/a.md", line: 2, endLine: 2, body: "一つ目" },
    ]);

    expect(prompt).toBe(
      "/a.md:2 この2行目について\n一つ目\n\n/a.md:10 この10行目について\n二つ目\n\n/b.md:1 この1行目について\n三つ目",
    );
  });

  // 前後の空白は指示として意味がないので落とす
  it("コメントの前後の空白を取り除く", () => {
    expect(buildPrompt([{ path: "/a.md", line: 1, endLine: 1, body: "\n  直して  \n" }])).toBe(
      "/a.md:1 この1行目について\n直して",
    );
  });
});
