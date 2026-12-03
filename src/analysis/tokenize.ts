const segmenter = new Intl.Segmenter("ja", { granularity: "word" });

// どの文書にも出てきて、文書の特徴にならない語
const STOP_WORDS = new Set([
  "これ",
  "それ",
  "あれ",
  "この",
  "その",
  "する",
  "ある",
  "いる",
  "なる",
  "こと",
  "もの",
  "ため",
  "よう",
  "から",
  "まで",
  "など",
  "ない",
  "です",
  "ます",
  "the",
  "and",
  "for",
  "with",
  "this",
  "that",
  "are",
  "is",
  "of",
  "to",
  "in",
]);

// 文書を語に分ける。AI を使わず、同じ文書からは毎回同じ語が出るようにする
export function tokenize(text: string): string[] {
  const words: string[] = [];
  for (const { segment, isWordLike } of segmenter.segment(text)) {
    const word = segment.toLowerCase();
    if (!isWordLike || [...word].length < 2 || /^\d+$/.test(word) || STOP_WORDS.has(word)) {
      continue;
    }
    words.push(word);
  }
  return words;
}
