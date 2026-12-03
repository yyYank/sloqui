import { describe, expect, it } from "vitest";
import { tokenize } from "./tokenize";

describe("tokenize", () => {
  // 日本語も語に分け、英字は小文字にそろえて同じ語として数えられるようにする
  it("日本語と英字を語に分け、英字は小文字にする", () => {
    expect(tokenize("設計書のADRを整理する")).toEqual(["設計", "adr", "整理"]);
  });

  // 助詞・1 文字の語・数字だけの語・ありふれた語は、文書の特徴にならないので除く
  it("1 文字の語・数字・ありふれた語を除く", () => {
    expect(tokenize("2026 年に これ を する the API")).toEqual(["api"]);
  });
});
