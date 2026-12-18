import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);

// 記録は全部で数百 MB になるので、まず rg でファイル名を含む記録だけに絞る（macOS の grep では数秒かかる）。
// シェルは通さず、ファイル名がオプションと読まれないよう -- の後ろに置く
export async function grepLogs(fileName: string, dir: string): Promise<string[]> {
  try {
    const { stdout } = await run(
      "rg",
      ["--files-with-matches", "--fixed-strings", "--no-ignore", "--hidden", "--glob", "*.jsonl", "--", fileName, dir],
      { maxBuffer: 16 * 1024 * 1024 },
    );
    return stdout.split("\n").filter((line) => line !== "");
  } catch (error) {
    // rg が入っていないときは、探せないことをサーバーのログに残す
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      console.error("[sloqui] rg (ripgrep) が見つからないため、セッションを探せません");
    }
    // 見つからない（終了コード 1）・フォルダがない（2）は、候補なしとして扱う
    return [];
  }
}
