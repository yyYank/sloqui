import { describe, expect, it } from "vitest";
import { collectDocFiles, type DirectoryEntryLike, type EntryLike, type FileEntryLike } from "./collectDocFiles";

function fileEntry(fullPath: string): FileEntryLike {
  return {
    isFile: true,
    isDirectory: false,
    fullPath,
    file: (success) => success(new File(["<p></p>"], fullPath.split("/").pop() ?? "")),
  };
}

// ブラウザの readEntries は一度に全部を返さず、空配列を返すまで呼び続ける必要がある
function dirEntry(fullPath: string, children: EntryLike[], batchSize = 100): DirectoryEntryLike {
  return {
    isFile: false,
    isDirectory: true,
    fullPath,
    createReader: () => {
      let offset = 0;
      return {
        readEntries: (success) => {
          const batch = children.slice(offset, offset + batchSize);
          offset += batch.length;
          success(batch);
        },
      };
    },
  };
}

describe("collectDocFiles", () => {
  // フォルダの中を下の階層までたどり、HTML と Markdown だけをパス順に集める
  it("入れ子のフォルダから HTML と Markdown だけをパス順に集める", async () => {
    const root = dirEntry("/work", [
      fileEntry("/work/b.html"),
      fileEntry("/work/data.csv"),
      dirEntry("/work/2026-12-02", [fileEntry("/work/2026-12-02/event.HTM"), fileEntry("/work/2026-12-02/run.py")]),
      fileEntry("/work/a.html"),
      fileEntry("/work/plan.MD"),
    ]);

    const files = await collectDocFiles([root]);

    expect(files.map((f) => f.path)).toEqual([
      "work/2026-12-02/event.HTM",
      "work/a.html",
      "work/b.html",
      "work/plan.MD",
    ]);
  });

  // フォルダでなくファイルを直接ドロップしても読める
  it("直接ドロップされたファイルも集める", async () => {
    const files = await collectDocFiles([fileEntry("/single.html"), fileEntry("/note.md"), fileEntry("/note.txt")]);

    expect(files.map((f) => f.path)).toEqual(["note.md", "single.html"]);
  });

  // readEntries を 1 回しか呼ばないと、大きなフォルダの途中までしか読めない
  it("readEntries が分けて返しても全部を集める", async () => {
    const children = Array.from({ length: 5 }, (_, i) => fileEntry(`/many/${i}.html`));

    const files = await collectDocFiles([dirEntry("/many", children, 2)]);

    expect(files).toHaveLength(5);
  });
});
