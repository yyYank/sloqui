import { describe, expect, it } from "vitest";
import { PREVIEW_SANDBOX } from "./previewSandbox";

describe("PREVIEW_SANDBOX", () => {
  // リンクを新しいタブで開けて、開いた先のページは sandbox の制限なしにふつうに動く
  it("新しいタブを開けて、開いた先は sandbox の外で動く", () => {
    expect(PREVIEW_SANDBOX.split(" ")).toEqual(
      expect.arrayContaining(["allow-scripts", "allow-popups", "allow-popups-to-escape-sandbox"]),
    );
  });

  // AI が書いた HTML のスクリプトが sloqui の画面や API に触れないよう、origin は持たせない
  it("allow-same-origin は付けない", () => {
    expect(PREVIEW_SANDBOX.split(" ")).not.toContain("allow-same-origin");
  });
});
