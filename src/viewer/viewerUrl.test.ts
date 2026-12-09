import { describe, expect, it } from "vitest";
import { initialPath } from "./initialPath";
import { initialQuery, viewerUrl } from "./viewerUrl";

describe("viewerUrl", () => {
  // 選んでいる文書を URL に残し、読み込み直しても同じ文書を開けるようにする
  it("選んでいる文書の path を ?path= に入れる", () => {
    expect(viewerUrl("/", { path: "2026-11/a b.md", pathQuery: "", keyword: "" })).toBe("/?path=2026-11%2Fa+b.md");
  });

  // 何も選ばず、検索もしていないときは、何も付けない
  it("選んでおらず検索もしていなければ pathname だけにする", () => {
    expect(viewerUrl("/", { path: null, pathQuery: "", keyword: "" })).toBe("/");
  });

  // path の絞り込みとキーワードも URL に残す。空の条件は付けない
  it("path の絞り込みとキーワードを、入っているものだけ付ける", () => {
    expect(viewerUrl("/", { path: "a.md", pathQuery: "git", keyword: "" })).toBe("/?path=a.md&pathQuery=git");
    expect(viewerUrl("/", { path: null, pathQuery: "", keyword: "検索" })).toBe("/?keyword=%E6%A4%9C%E7%B4%A2");
  });

  // URL に残した path を、読み込み直したときに initialPath がそのまま選べる
  it("作った URL から読み込み直すと、同じ文書を選ぶ", () => {
    const url = new URL(viewerUrl("/", { path: "2026-11/a b.md", pathQuery: "", keyword: "" }), "http://localhost");

    expect(initialPath(url.search, ["first.md", "2026-11/a b.md"], null)).toBe("2026-11/a b.md");
  });
});

describe("initialQuery", () => {
  // 読み込み直したときに、URL に残した検索の条件を入力欄に戻す
  it("URL から path の絞り込みとキーワードを読む", () => {
    const url = new URL(viewerUrl("/", { path: "a.md", pathQuery: "git", keyword: "検索" }), "http://localhost");

    expect(initialQuery(url.search)).toEqual({ pathQuery: "git", keyword: "検索" });
  });

  // 条件がなければ空にする
  it("条件がなければ空にする", () => {
    expect(initialQuery("?path=a.md")).toEqual({ pathQuery: "", keyword: "" });
  });
});
