import { describe, expect, it } from "vitest";
import { highlight } from "./highlight";

describe("highlight", () => {
  // 絞り込みの語に当たる所を、目立たせる部分として分ける（大文字・小文字は区別しない）
  it("語に当たる所を分ける", () => {
    expect(highlight("Slop dump の slop", "slop")).toEqual([
      { text: "Slop", hit: true },
      { text: " dump の ", hit: false },
      { text: "slop", hit: true },
    ]);
  });

  // 語がなければ、全体をそのまま返す
  it("語が空なら分けない", () => {
    expect(highlight("環境変数", "  ")).toEqual([{ text: "環境変数", hit: false }]);
  });

  // 正規表現の記号を含む語も、そのままの文字として探す
  it("記号を含む語も文字として探す", () => {
    expect(highlight("a.b と axb", "a.b")).toEqual([
      { text: "a.b", hit: true },
      { text: " と axb", hit: false },
    ]);
  });
});
