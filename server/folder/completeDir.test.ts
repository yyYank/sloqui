import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { completeDir } from "./completeDir";

describe("completeDir", () => {
  let home: string;

  beforeEach(async () => {
    home = await mkdtemp(join(tmpdir(), "sloqui-complete-"));
    await mkdir(join(home, "Desktop"));
    await mkdir(join(home, "Documents"));
    await mkdir(join(home, "Downloads"));
    await mkdir(join(home, ".config"));
    await writeFile(join(home, "Desk.txt"), "");
  });

  afterEach(async () => {
    await rm(home, { recursive: true, force: true });
  });

  // ~/Desk と打てば ~/Desktop/ が出る。ファイルは候補にしない
  it("~ 始まりの入力を、フォルダだけで補完する", async () => {
    expect(await completeDir("~/Desk", home)).toEqual(["~/Desktop/"]);
  });

  // 大文字小文字を区別せず、名前順に並べる
  it("前方一致する候補を名前順に返す", async () => {
    expect(await completeDir("~/do", home)).toEqual(["~/Documents/", "~/Downloads/"]);
  });

  // / で終わっていれば、その中のフォルダを全部出す。隠しフォルダは出さない
  it("/ で終わる入力は中のフォルダを返し、隠しフォルダは除く", async () => {
    expect(await completeDir("~/", home)).toEqual(["~/Desktop/", "~/Documents/", "~/Downloads/"]);
  });

  // . を打ったときだけ隠しフォルダを出す
  it(". で始めたときは隠しフォルダも返す", async () => {
    expect(await completeDir("~/.co", home)).toEqual(["~/.config/"]);
  });

  // 絶対 path で打っても補完できる
  it("絶対 path の入力も補完する", async () => {
    expect(await completeDir(join(home, "Desk"), home)).toEqual([join(home, "Desktop/")]);
  });

  // 存在しないフォルダの中を補完しようとしても、エラーにせず候補なしにする
  it("親フォルダがなければ空を返す", async () => {
    expect(await completeDir("~/nothing/a", home)).toEqual([]);
  });
});
