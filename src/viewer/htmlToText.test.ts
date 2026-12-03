// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { htmlToText } from "./htmlToText";

describe("htmlToText", () => {
  // 画面に見える文字だけを、ブロックごとに 1 行として取り出す
  it("見出し・段落・表のセルを行に分けて取り出す", () => {
    const html = `<!doctype html><html><head><title>題</title></head><body>
      <h1>配信実績</h1><p>11 月の<b>配信</b>まとめ</p>
      <table><tr><td>日付</td><td>件数</td></tr></table>
      <ul><li>一つ目</li><li>二つ目</li></ul>
    </body></html>`;

    expect(htmlToText(html)).toBe("配信実績\n11 月の配信まとめ\n日付\n件数\n一つ目\n二つ目");
  });

  // style や script の中身は画面に出ないので、検索の対象にしない
  it("style と script の中身は含めない", () => {
    const html = "<style>:root { --bg: #fff; }</style><p>本文</p><script>const secret = 1;</script>";

    expect(htmlToText(html)).toBe("本文");
  });
});
