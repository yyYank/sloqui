// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { highlightHtml } from "./highlight";

describe("highlightHtml", () => {
  // HTML にしたあとの文字の部分だけで、語を <mark> で囲む
  it("文字の部分の語を mark で囲む", () => {
    expect(highlightHtml("<p><strong>環境変数</strong>を足す。環境変数は 1 行</p>", "環境変数")).toBe(
      "<p><strong><mark>環境変数</mark></strong>を足す。<mark>環境変数</mark>は 1 行</p>",
    );
  });

  // 属性の中は変えない。文字の中の < などは文字のまま残す
  it("属性の中は変えず、文字の中の記号は文字のまま残す", () => {
    expect(highlightHtml('<a href="/x?q=env">env</a> &lt;env&gt;', "env")).toBe(
      '<a href="/x?q=env"><mark>env</mark></a> &lt;<mark>env</mark>&gt;',
    );
  });

  // 語がなければ、そのまま返す
  it("語が空ならそのまま返す", () => {
    expect(highlightHtml("<p>x</p>", " ")).toBe("<p>x</p>");
  });
});
