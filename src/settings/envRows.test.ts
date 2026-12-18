import { describe, expect, it } from "vitest";
import { toEnv, toRows } from "./envRows";

describe("envRows", () => {
  // 保存してある環境変数を、画面で編集する行にする
  it("環境変数を、名前と値の行にする", () => {
    expect(toRows({ SLOP_DUMP: "1", MODE: "dump" })).toEqual([
      { name: "SLOP_DUMP", value: "1" },
      { name: "MODE", value: "dump" },
    ]);
  });

  // 名前の前後の空白は除き、名前が空の行は保存しない
  it("行を環境変数にし、名前が空の行は除く", () => {
    expect(
      toEnv([
        { name: " SLOP_DUMP ", value: "1" },
        { name: "", value: "捨てる" },
      ]),
    ).toEqual({ SLOP_DUMP: "1" });
  });
});
