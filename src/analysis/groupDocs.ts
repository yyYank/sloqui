import { type TermWeights, tfidf } from "./tfidf";
import { tokenize } from "./tokenize";

export type DocGroup = {
  paths: string[];
  terms: string[];
  folders: string[];
};

// これより似ている文書どうしを、同じグループにする
const SIMILARITY = 0.3;
// グループの名前として出す語の数
const MAX_TERMS = 8;

function cosine(a: TermWeights, b: TermWeights): number {
  let sum = 0;
  for (const [word, weight] of a) {
    sum += weight * (b.get(word) ?? 0);
  }
  return sum;
}

function folderOf(path: string): string {
  const slash = path.lastIndexOf("/");
  return slash < 0 ? "." : path.slice(0, slash);
}

// 語の重なりから似た文書をまとめ、共通する語と、入っているフォルダを添える
export function groupDocs(docs: { path: string; text: string }[]): DocGroup[] {
  const weights = tfidf(docs.map((doc) => tokenize(doc.text)));

  // 似ている文書をつないでいき、つながった文書を 1 つのグループにする
  const parent = docs.map((_, i) => i);
  const root = (i: number): number => {
    while (parent[i] !== i) {
      i = parent[i];
    }
    return i;
  };
  for (let i = 0; i < docs.length; i++) {
    for (let j = i + 1; j < docs.length; j++) {
      if (cosine(weights[i], weights[j]) >= SIMILARITY) {
        parent[root(j)] = root(i);
      }
    }
  }
  const members = new Map<number, number[]>();
  docs.forEach((_, i) => {
    members.set(root(i), [...(members.get(root(i)) ?? []), i]);
  });

  return [...members.values()]
    .filter((indexes) => indexes.length > 1)
    .map((indexes) => {
      // 半分を超える文書に出る語だけを、重みの合計が大きい順に出す
      const total = new Map<string, number>();
      const count = new Map<string, number>();
      for (const i of indexes) {
        for (const [word, weight] of weights[i]) {
          total.set(word, (total.get(word) ?? 0) + weight);
          count.set(word, (count.get(word) ?? 0) + 1);
        }
      }
      const terms = [...total]
        .filter(([word]) => (count.get(word) ?? 0) * 2 > indexes.length)
        .sort((a, b) => b[1] - a[1])
        .slice(0, MAX_TERMS)
        .map(([word]) => word);
      const paths = indexes.map((i) => docs[i].path).sort();
      const folders = [...new Set(paths.map(folderOf))].sort();
      return { paths, terms, folders };
    })
    .sort((a, b) => b.paths.length - a.paths.length || a.paths[0].localeCompare(b.paths[0]));
}
