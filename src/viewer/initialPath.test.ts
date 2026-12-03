import { describe, expect, it } from "vitest";
import { initialPath } from "./initialPath";

const paths = ["design/adr-001.md", "notes/2026-12/adr-cache.html", "work/memo.md"];

describe("initialPath", () => {
  // 分析ページから ?path= 付きで開かれたら、その文書を選ぶ
  it("URL の path が一覧にあれば、その文書を選ぶ", () => {
    expect(initialPath("?path=notes%2F2026-12%2Fadr-cache.html", paths, "work/memo.md")).toBe(
      "notes/2026-12/adr-cache.html",
    );
  });

  // 一覧にない path では、任意のファイルを開く口にしない
  it("URL の path が一覧になければ、今選んでいる文書のままにする", () => {
    expect(initialPath("?path=..%2Fsecret.md", paths, "work/memo.md")).toBe("work/memo.md");
  });

  // URL に指定がなく、今の文書も一覧から消えていたら、先頭の文書を選ぶ
  it("指定がなく今の文書もなければ、先頭の文書を選ぶ", () => {
    expect(initialPath("", paths, "deleted.md")).toBe("design/adr-001.md");
    expect(initialPath("", [], null)).toBeNull();
  });
});
