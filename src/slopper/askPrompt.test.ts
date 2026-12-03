import { describe, expect, it } from "vitest";
import { buildAskPrompt, MAX_QUOTE_CHARS, quoteLines } from "./askPrompt";

const numbered = (count: number) => Array.from({ length: count }, (_, i) => `行${i + 1}`).join("\n");

describe("quoteLines", () => {
  // コメントした行に > を付け、前後 20 行を行番号付きで並べる
  it("コメントした行と前後 20 行を、行番号付きで引用する", () => {
    const quote = quoteLines(numbered(100), 50, 51);
    const lines = quote.split("\n");

    expect(lines[0]).toBe("  30 | 行30");
    expect(lines).toContain("> 50 | 行50");
    expect(lines).toContain("> 51 | 行51");
    expect(lines).toContain("  49 | 行49");
    expect(lines.at(-1)).toBe("  71 | 行71");
  });

  // ファイルの最初や最後で、ない行を引用しない
  it("ファイルの端では、ある行だけを引用する", () => {
    expect(quoteLines("一\n二\n三", 1, 1)).toBe("> 1 | 一\n  2 | 二\n  3 | 三");
  });

  // 1 行が長い HTML でも、コメントした行は残しつつ全体を上限に収める
  it("全体が上限を超えるときは、前後を減らして収める", () => {
    const long = "あ".repeat(1000);
    const source = Array.from({ length: 50 }, () => long).join("\n");

    const quote = quoteLines(source, 25, 25);

    expect(quote.length).toBeLessThanOrEqual(MAX_QUOTE_CHARS);
    expect(quote).toContain("> 25 | ");
  });
});

describe("buildAskPrompt", () => {
  // path:行番号 とコメントのあとに、今のファイルの該当箇所を付ける
  it("コメントのプロンプトに、該当箇所の引用を付ける", () => {
    const prompt = buildAskPrompt({ path: "/a.md", line: 2, endLine: 2, body: "ここ変？" }, "一\n二\n三");

    expect(prompt).toBe(
      "/a.md:2 この2行目について\nここ変？\n\n今のファイルの該当箇所（> がコメントした行）:\n```\n  1 | 一\n> 2 | 二\n  3 | 三\n```",
    );
  });
});
