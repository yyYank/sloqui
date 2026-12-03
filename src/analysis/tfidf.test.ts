import { describe, expect, it } from "vitest";
import { tfidf } from "./tfidf";

describe("tfidf", () => {
  // どの文書にも出る語は、文書を見分ける手がかりにならないので重みを持たない
  it("すべての文書に出る語は含めない", () => {
    const weights = tfidf([
      ["設計", "adr"],
      ["設計", "配信"],
    ]);

    expect(weights[0].has("設計")).toBe(false);
    expect(weights[1].has("設計")).toBe(false);
  });

  // その文書にだけ何度も出る語ほど重くなる
  it("その文書に多く出る語ほど重い", () => {
    const [weights] = tfidf([["adr", "adr", "決定"], ["配信"]]);

    expect(weights.get("adr")).toBeGreaterThan(weights.get("決定") ?? 0);
  });

  // 長さを 1 にそろえ、長い文書ほど似て見えることのないようにする
  it("文書ごとの重みは長さ 1 にそろえる", () => {
    const [weights] = tfidf([["adr", "決定"], ["配信"]]);
    const length = Math.hypot(...weights.values());

    expect(length).toBeCloseTo(1);
  });
});
