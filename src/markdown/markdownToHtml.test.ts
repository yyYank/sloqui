// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { markdownToHtml, renderMarkdown } from "./markdownToHtml";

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

  // クリックした場所を元の md の行に戻せるよう、ブロックごとに始まりと終わりの行を付ける
  it("ブロックごとに元の md の行番号を付ける", () => {
    const html = markdownToHtml("# 計画\n\n本文の\n続き\n\n- 一つ目\n- 二つ目\n");

    expect(html).toContain('<div data-sloqui-line="1" data-sloqui-end="1"><h1>計画</h1>');
    expect(html).toContain('<div data-sloqui-line="3" data-sloqui-end="4"><p>本文の');
    expect(html).toContain('<div data-sloqui-line="6" data-sloqui-end="7"><ul>');
  });
});

describe("renderMarkdown", () => {
  // Slopper の返事のような短い md を、画面に埋め込む HTML にする
  it("Markdown を HTML の断片にする", () => {
    expect(renderMarkdown("**【結論】**\n- 一つ目")).toBe(
      "<p><strong>【結論】</strong></p>\n<ul>\n<li>一つ目</li>\n</ul>\n",
    );
  });

  // 返事はアプリの画面に直接埋め込むので、危険な HTML は必ず取り除く
  it("script やイベント属性を取り除く", () => {
    const html = renderMarkdown('<script>alert(1)</script><img src="x" onerror="alert(1)">');

    expect(html).not.toContain("<script");
    expect(html).not.toContain("onerror");
  });
});

describe("記号で閉じる太字", () => {
  // 【】などの記号で閉じた ** のすぐあとに文字が続いても、太字にする（CommonMark のままでは太字にならない）
  it.each([
    ["閉じの前が記号", "**【結論】**こういう", "<strong>【結論】</strong>こういう"],
    ["開きの後が記号", "答えは**「はい」**です", "答えは<strong>「はい」</strong>です"],
  ])("%sでも太字にする", (_label, markdown, expected) => {
    expect(renderMarkdown(markdown)).toContain(expected);
    expect(markdownToHtml(markdown)).toContain(expected);
  });

  // ふつうの太字と、閉じのない ** はいままでどおり
  it("ふつうの太字と閉じのない ** は変えない", () => {
    expect(renderMarkdown("**太字**と*斜体*")).toContain("<strong>太字</strong>と<em>斜体</em>");
    expect(renderMarkdown("2 ** 3")).toContain("2 ** 3");
  });
});
