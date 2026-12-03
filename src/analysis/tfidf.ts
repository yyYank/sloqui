export type TermWeights = Map<string, number>;

// 文書ごとに、その文書をほかの文書と見分ける語の重みを出す。重みの長さは 1 にそろえる
export function tfidf(docs: string[][]): TermWeights[] {
  const docCount = new Map<string, number>();
  for (const words of docs) {
    for (const word of new Set(words)) {
      docCount.set(word, (docCount.get(word) ?? 0) + 1);
    }
  }

  return docs.map((words) => {
    const counts = new Map<string, number>();
    for (const word of words) {
      counts.set(word, (counts.get(word) ?? 0) + 1);
    }
    const weights: TermWeights = new Map();
    for (const [word, count] of counts) {
      const idf = Math.log(docs.length / (docCount.get(word) ?? 1));
      if (idf > 0) {
        weights.set(word, (count / words.length) * idf);
      }
    }
    const length = Math.hypot(...weights.values());
    for (const [word, weight] of weights) {
      weights.set(word, weight / length);
    }
    return weights;
  });
}
