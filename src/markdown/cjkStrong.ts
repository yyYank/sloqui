import type { TokenizerAndRendererExtension } from "marked";

// CommonMark では、「**【結論】**こういう」のように、記号で閉じた ** のすぐあとに文字が続くと太字にならない。
// 日本語では語の間に空白を入れないので、AI の出力でよく起きる。** で囲んだ間に * も改行もなく、
// 内側の両端が空白でなければ太字にする
export const cjkStrong: TokenizerAndRendererExtension = {
  name: "cjkStrong",
  level: "inline",
  start: (src) => {
    const at = src.indexOf("**");
    return at === -1 ? undefined : at;
  },
  tokenizer(src) {
    const match = /^\*\*(?!\s)([^*\n]+?)(?<!\s)\*\*/.exec(src);
    if (!match?.[1]) {
      return undefined;
    }
    return { type: "strong", raw: match[0], text: match[1], tokens: this.lexer.inlineTokens(match[1]) };
  },
};
