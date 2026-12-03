import { buildPrompt, type LineComment } from "../prompt/buildPrompt";

// 引用の前後に付ける行数と、引用全体の上限。1 行がとても長い HTML でも大きくなりすぎないようにする
export const CONTEXT_LINES = 20;
export const MAX_QUOTE_CHARS = 8000;
const MAX_LINE_CHARS = 400;

function format(lines: string[], from: number, to: number, line: number, endLine: number): string {
  const width = String(to).length;
  const out: string[] = [];
  for (let n = from; n <= to; n++) {
    const text = lines[n - 1] ?? "";
    const cut = text.length > MAX_LINE_CHARS ? `${text.slice(0, MAX_LINE_CHARS)}…` : text;
    const mark = n >= line && n <= endLine ? ">" : " ";
    out.push(`${mark} ${String(n).padStart(width)} | ${cut}`);
  }
  return out.join("\n");
}

// コメントした行と前後を、行番号付きで引用する。コメントした行には > を付ける
export function quoteLines(source: string, line: number, endLine: number): string {
  const lines = source.split("\n");
  // 上限に収まるまで前後を減らす。コメントした行だけでも超えるときは、末尾を切る
  for (let context = CONTEXT_LINES; context >= 0; context--) {
    const from = Math.max(1, line - context);
    const to = Math.min(lines.length, endLine + context);
    const quote = format(lines, from, to, line, endLine);
    if (quote.length <= MAX_QUOTE_CHARS || context === 0) {
      return quote.length <= MAX_QUOTE_CHARS ? quote : `${quote.slice(0, MAX_QUOTE_CHARS - 1)}…`;
    }
  }
  return "";
}

// Slopper に最初に聞くときのプロンプト。Slopper は今のファイルの場所も中身も知らないことがあるので、
// 今の中身を引用して、ファイルを読まなくても答えられるようにする
export function buildAskPrompt(comment: LineComment, source: string): string {
  const quote = quoteLines(source, comment.line, comment.endLine);
  return `${buildPrompt([comment])}\n\n今のファイルの該当箇所（> がコメントした行）:\n\`\`\`\n${quote}\n\`\`\``;
}
