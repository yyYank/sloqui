// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { markdownToHtml } from "./markdownToHtml";

describe("markdownToHtml", () => {
  // iframe にそのまま渡せる、1 枚の HTML にする
  it("Markdown を HTML の文書にする", () => {
    const html = markdownToHtml("# 計画\n\n- **太字**");

    expect(html).toMatch(/^<!doctype html>/);
    expect(html).toContain("<h1>計画</h1>");
    expect(html).toContain("<li><strong>太字</strong></li>");
  });

  // AI が書いた Markdown に混ざった危険な HTML を取り除く
  it("script やイベント属性を取り除く", () => {
    const html = markdownToHtml('<script>alert(1)</script><img src="x" onerror="alert(1)">');

    expect(html).not.toContain("<script");
    expect(html).not.toContain("onerror");
  });
});
