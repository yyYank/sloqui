import { describe, expect, it } from "vitest";
import { moveSelection } from "./moveSelection";

describe("moveSelection", () => {
  // ↓ で次、↑ で前のセッションに移る
  it("↓ で次、↑ で前に移る", () => {
    expect(moveSelection(1, 5, "ArrowDown")).toBe(2);
    expect(moveSelection(1, 5, "ArrowUp")).toBe(0);
  });

  // まだ選んでいなければ、↓ で先頭、↑ で末尾を選ぶ
  it("選んでいなければ、↓ で先頭・↑ で末尾を選ぶ", () => {
    expect(moveSelection(-1, 5, "ArrowDown")).toBe(0);
    expect(moveSelection(-1, 5, "ArrowUp")).toBe(4);
  });

  // 端では止まり、回り込まない
  it("端では止まる", () => {
    expect(moveSelection(4, 5, "ArrowDown")).toBe(4);
    expect(moveSelection(0, 5, "ArrowUp")).toBe(0);
  });

  // 上下以外のキーと、空の一覧では動かさない
  it("上下以外のキーと空の一覧では null を返す", () => {
    expect(moveSelection(1, 5, "Enter")).toBeNull();
    expect(moveSelection(-1, 0, "ArrowDown")).toBeNull();
  });
});
