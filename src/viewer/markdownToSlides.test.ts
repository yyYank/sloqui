import { describe, expect, it } from "vitest";
import { isMarp, markdownToSlides } from "./markdownToSlides";

describe("isMarp", () => {
  // Marp の md として書かれたものだけを見分ける
  it("front matter に marp: true があれば true", () => {
    expect(isMarp("---\nmarp: true\ntheme: gaia\n---\n# 題")).toBe(true);
  });

  it("front matter がない、または marp: true がなければ false", () => {
    expect(isMarp("# 題\n\nmarp: true")).toBe(false);
    expect(isMarp("---\ntitle: 題\n---\n# 題")).toBe(false);
  });
});

describe("markdownToSlides", () => {
  // marp: true がない md でも、見出しごとにスライドへ分ける
  it("marp: true がない md も、見出しごとのスライドにする", () => {
    const html = markdownToSlides("# 表紙\n\n## 一つ目\n\n本文\n\n## 二つ目\n\n本文");

    expect(html).toMatch(/^<!doctype html>/);
    expect(html.match(/<svg data-marpit-svg/g)).toHaveLength(3);
    expect(html).toContain("一つ目");
  });

  // Marp のテーマの CSS も一緒に入れて、iframe の中だけで見た目が完結するようにする
  it("Marp の CSS を文書の中に入れる", () => {
    expect(markdownToSlides("# 題")).toContain("div.marpit");
  });
});
