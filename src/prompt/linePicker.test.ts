import { describe, expect, it } from "vitest";
import { withLinePicker } from "./linePicker";

describe("withLinePicker", () => {
  // 元の文書のスクリプトや要素がそろってから動くよう、</body> の直前に差し込む
  it("</body> の直前にスクリプトを差し込む", () => {
    const html = withLinePicker("<html><body><p>本文</p></BODY></html>");

    expect(html).toMatch(/^<html><body><p>本文<\/p><script>[\s\S]*sloqui:pick[\s\S]*<\/script><\/BODY><\/html>$/);
  });

  // </body> を省いた HTML もあるので、そのときは最後に足す
  it("</body> がなければ最後に足す", () => {
    expect(withLinePicker("<p>本文</p>")).toMatch(/^<p>本文<\/p><script>[\s\S]*<\/script>$/);
  });
});

describe("差し込んだスクリプトのハイライト", () => {
  // 差し込んだスクリプトを本当に動かして、親の画面から届いた範囲に印が付くかを見る
  async function render(html: string) {
    // jsdom の型定義は入れていないので、使う部分だけの型を付けて読み込む
    const specifier = "jsdom";
    const { JSDOM } = (await import(specifier)) as {
      JSDOM: new (html: string, options: { runScripts: "dangerously" }) => { window: Window & typeof globalThis };
    };
    const dom = new JSDOM(withLinePicker(html), { runScripts: "dangerously" });
    const highlight = (ranges: unknown[]) =>
      dom.window.dispatchEvent(
        new dom.window.MessageEvent("message", { data: { type: "sloqui:highlight", ranges }, source: dom.window }),
      );
    const marked = () =>
      [...dom.window.document.querySelectorAll("[data-sloqui-commented]")].map((el) => el.textContent);
    return { highlight, marked };
  }

  // md は、コメントしたブロックの行の範囲がそのまま一致する
  it("コメントした行の範囲のブロックに印を付ける", async () => {
    const { highlight, marked } = await render(
      '<body><div data-sloqui-line="1" data-sloqui-end="1"><h1>題</h1></div><div data-sloqui-line="3" data-sloqui-end="4"><p>本文</p></div></body>',
    );

    highlight([{ line: 3, endLine: 4, text: "本文" }]);

    expect(marked()).toEqual(["本文"]);
  });

  // HTML は 1 行に要素がいくつも並ぶので、クリックした要素の文字で絞り、いちばん内側に印を付ける
  it("同じ行の要素は、文字が同じいちばん内側の要素だけに印を付ける", async () => {
    const { highlight, marked } = await render(
      '<body data-sloqui-line="1"><p data-sloqui-line="1"><b data-sloqui-line="1">太字</b></p><p data-sloqui-line="1">別の段落</p></body>',
    );

    highlight([{ line: 1, endLine: 1, text: "太字" }]);

    expect(marked()).toEqual(["太字"]);
  });

  // コメントを消したら、印も消える
  it("新しい範囲が届いたら、前の印を消す", async () => {
    const { highlight, marked } = await render('<body><div data-sloqui-line="1"><p>本文</p></div></body>');

    highlight([{ line: 1, endLine: 1, text: "本文" }]);
    highlight([]);

    expect(marked()).toEqual([]);
  });
});

describe("差し込んだスクリプトのリンク", () => {
  // 差し込んだスクリプトを本当に動かして、リンクを押したときの開き先を見る
  async function clickLink(html: string) {
    const specifier = "jsdom";
    const { JSDOM } = (await import(specifier)) as {
      JSDOM: new (html: string, options: { runScripts: "dangerously" }) => { window: Window & typeof globalThis };
    };
    const dom = new JSDOM(withLinePicker(html), { runScripts: "dangerously" });
    // jsdom は画面を移れないので、移る前に止める
    dom.window.addEventListener("click", (e) => e.preventDefault());
    const link = dom.window.document.querySelector("a");
    link?.click();
    return link;
  }

  // iframe の中で開くと外のサイトは表示を断るので、HTML のリンクも新しいタブで開く
  it("リンクを押すと新しいタブで開く", async () => {
    const link = await clickLink('<body><p><a href="https://example.com/">外</a></p></body>');

    expect(link?.getAttribute("target")).toBe("_blank");
    expect(link?.getAttribute("rel")).toBe("noopener noreferrer");
  });

  // ページの中の見出しへ飛ぶリンクは、今の表示の中で動かす
  it("# で始まるリンクは新しいタブにしない", async () => {
    const link = await clickLink('<body><a href="#top">上へ</a></body>');

    expect(link?.getAttribute("target")).toBeNull();
  });
});
