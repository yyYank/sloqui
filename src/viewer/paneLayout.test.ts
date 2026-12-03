import { describe, expect, it } from "vitest";
import { clampWidth, DEFAULT_LAYOUT, MAX_WIDTH, MIN_WIDTH, parseLayout } from "./paneLayout";

describe("clampWidth", () => {
  // ドラッグしすぎても、読める幅の範囲に収める
  it("幅を最小と最大の間に収める", () => {
    expect(clampWidth(10)).toBe(MIN_WIDTH);
    expect(clampWidth(300)).toBe(300);
    expect(clampWidth(5000)).toBe(MAX_WIDTH);
  });
});

describe("parseLayout", () => {
  // 前回の幅と畳んだ状態を、そのまま戻す
  it("保存した幅と開閉を読む", () => {
    const saved = JSON.stringify({ leftWidth: 200, rightWidth: 400, leftOpen: false, rightOpen: true });

    expect(parseLayout(saved)).toEqual({ leftWidth: 200, rightWidth: 400, leftOpen: false, rightOpen: true });
  });

  // 保存がない・壊れているときは、初期の並びにする
  it("保存がないか壊れていれば初期値にする", () => {
    expect(parseLayout(null)).toEqual(DEFAULT_LAYOUT);
    expect(parseLayout("{壊れた")).toEqual(DEFAULT_LAYOUT);
  });

  // おかしな値は、その項目だけ初期値か範囲内の値に置き換える
  it("型の違う項目は初期値に、範囲外の幅は範囲内にする", () => {
    const saved = JSON.stringify({ leftWidth: "広い", rightWidth: 9999, leftOpen: "yes" });

    expect(parseLayout(saved)).toEqual({ ...DEFAULT_LAYOUT, rightWidth: MAX_WIDTH });
  });
});
