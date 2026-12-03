import { describe, expect, it } from "vitest";
import { annotateHtmlLines } from "./annotateHtmlLines";

describe("annotateHtmlLines", () => {
  // 開始タグの名前のすぐ後ろに、そのタグが始まる行番号を入れる
  it("開始タグに行番号を書き足す", () => {
    const html = '<main>\n  <h1>題</h1>\n  <p class="x">本文</p>\n</main>';

    expect(annotateHtmlLines(html)).toBe(
      '<main data-sloqui-line="1">\n  <h1 data-sloqui-line="2">題</h1>\n  <p data-sloqui-line="3" class="x">本文</p>\n</main>',
    );
  });

  // 終了タグ・doctype・コメントの中はタグではないので触らない
  it("終了タグ・doctype・コメントには書き足さない", () => {
    const html = "<!doctype html>\n<!-- <p>コメント</p> -->\n<p>本文</p>";

    expect(annotateHtmlLines(html)).toBe('<!doctype html>\n<!-- <p>コメント</p> -->\n<p data-sloqui-line="3">本文</p>');
  });

  // script や style の中の < はタグではない。書き換えると中身が壊れる
  it("script・style の中身は書き換えない", () => {
    const html = '<script>\nif (a <b) { x = "<p>"; }\n</script>\n<style>a<b{}</style>\n<p>本文</p>';

    expect(annotateHtmlLines(html)).toBe(
      '<script data-sloqui-line="1">\nif (a <b) { x = "<p>"; }\n</script>\n<style data-sloqui-line="4">a<b{}</style>\n<p data-sloqui-line="5">本文</p>',
    );
  });

  // 属性の値に > や改行が入っていても、タグの終わりと取り違えない
  it("属性の値の中の > と改行を飛ばして行を数える", () => {
    const html = '<a title="1 > 0\n続き" href=x>リンク</a>\n<p>本文</p>';

    expect(annotateHtmlLines(html)).toBe(
      '<a data-sloqui-line="1" title="1 > 0\n続き" href=x>リンク</a>\n<p data-sloqui-line="3">本文</p>',
    );
  });

  // 大文字のタグや、閉じる script が大文字でも扱える
  it("タグ名の大文字小文字を区別しない", () => {
    const html = "<SCRIPT>x<y</Script>\n<P>本文</P>";

    expect(annotateHtmlLines(html)).toBe('<SCRIPT data-sloqui-line="1">x<y</Script>\n<P data-sloqui-line="2">本文</P>');
  });
});
