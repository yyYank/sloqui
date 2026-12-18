import { writeFile } from "node:fs/promises";
import type { SlopperKind } from "../slopper/traceSloppers";

// 元のセッションを fork した先に、引き継ぎの文書を書いてもらう指示。ファイルはサーバーが書くので、本文だけを返してもらう
export const DUMP_PROMPT = `sloqui から、このセッションの引き継ぎの文書を頼まれました。ファイルは編集せず、Markdown の本文だけを返してください。

次の見出しで書いてください。
- 目的（何を頼まれていたか）
- 決まったこと（人間が出した判断と、その理由）
- やったこと（変えたファイル・動かしたもの）
- 残っていること・次の一手
- 決まっていないこと

人間が言ったことと、あなたが補ったことは分けて書いてください。`;

const pad = (n: number) => String(n).padStart(2, "0");

const ymd = (at: Date) => `${at.getFullYear()}${pad(at.getMonth() + 1)}${pad(at.getDate())}`;
const hm = (at: Date) => `${pad(at.getHours())}${pad(at.getMinutes())}`;

// slop-dump-<agent>-<sessionId の先頭 8 文字>-<YYYYMMDD-HHmm>.md
export function dumpFileName(agent: SlopperKind, sessionId: string, at: Date): string {
  return `slop-dump-${agent}-${sessionId.slice(0, 8)}-${ymd(at)}-${hm(at)}.md`;
}

// 元をたどれるよう、AI ではなくサーバーが先頭に元のセッションの情報を書く
export function dumpDocument(source: { agent: SlopperKind; sessionId: string; cwd: string }, at: Date, reply: string) {
  const date = `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())} ${pad(at.getHours())}:${pad(at.getMinutes())}`;
  return `> slop dump：${source.agent} のセッション ${source.sessionId}（cwd: ${source.cwd}）から ${date} に作成\n\n${reply}`;
}

// 同じ名前のファイルがあれば上書きせず false を返す
export async function saveDump(path: string, text: string): Promise<boolean> {
  try {
    await writeFile(path, text, { flag: "wx" });
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") {
      return false;
    }
    throw error;
  }
}
