import { describe, expect, it } from "vitest";
import { orphanCwdConfirm } from "./orphanCwd";

describe("orphanCwdConfirm", () => {
  // サーバーが代わりに動かすフォルダを返したら、理由とそのフォルダを見せて聞く
  it("代わりに動かすフォルダが返ってきたら、理由とフォルダを入れた文を作る", () => {
    const message = orphanCwdConfirm({
      error: "セッションを動かしていたフォルダがありません: /repo",
      confirmCwd: "/sloqui/data/orphan-cwd",
    });

    expect(message).toBe(
      "セッションを動かしていたフォルダがありません: /repo\n\n代わりに次のフォルダで動かします。よいですか？\n/sloqui/data/orphan-cwd",
    );
  });

  // 同じ名前のファイルがあるなど、ほかの失敗では聞かない
  it("代わりに動かすフォルダがない返事では聞かない", () => {
    expect(orphanCwdConfirm({ error: "同じ名前のファイルがあります: a.md" })).toBeNull();
  });

  // 保存できた返事では聞かない
  it("保存できた返事では聞かない", () => {
    expect(orphanCwdConfirm({ path: "/work/a.md" })).toBeNull();
  });
});
