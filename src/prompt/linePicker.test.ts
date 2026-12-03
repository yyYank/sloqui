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
