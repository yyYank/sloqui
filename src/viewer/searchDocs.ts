export type SearchableDoc = {
  path: string;
  text: string;
};

export type SearchHit = {
  lineNumber: number;
  line: string;
};

export type SearchResult = {
  path: string;
  hits: SearchHit[];
};

export function searchDocs(docs: SearchableDoc[], query: { path: string; keyword: string }): SearchResult[] {
  const path = query.path.trim().toLowerCase();
  const keyword = query.keyword.trim().toLowerCase();
  const results: SearchResult[] = [];

  for (const doc of docs) {
    if (path && !doc.path.toLowerCase().includes(path)) {
      continue;
    }
    if (!keyword) {
      results.push({ path: doc.path, hits: [] });
      continue;
    }
    const hits = doc.text
      .split("\n")
      .map((line, i) => ({ lineNumber: i + 1, line }))
      .filter((hit) => hit.line.toLowerCase().includes(keyword));
    if (hits.length > 0) {
      results.push({ path: doc.path, hits });
    }
  }
  return results;
}
