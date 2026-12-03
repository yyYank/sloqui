import { readdir } from "node:fs/promises";
import { expandHome } from "./expandHome";

// 候補が多すぎると画面に並べきれないので、ここで打ち切る
const MAX_CANDIDATES = 50;

// 入力途中のフォルダ path から、続きの候補を返す。~ はホームフォルダとして扱う
export async function completeDir(input: string, home: string): Promise<string[]> {
  const slash = input.lastIndexOf("/");
  // 候補は、入力された書き方（~ 始まりか絶対 path か）のまま返す
  const typedParent = input.slice(0, slash + 1);
  const partial = input.slice(slash + 1).toLowerCase();
  if (!typedParent) {
    return [];
  }

  let entries: { name: string; isDirectory: () => boolean }[];
  try {
    entries = await readdir(expandHome(typedParent, home), { withFileTypes: true });
  } catch {
    return [];
  }

  return entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .filter((name) => name.toLowerCase().startsWith(partial))
    .filter((name) => !name.startsWith(".") || partial.startsWith("."))
    .sort((a, b) => a.localeCompare(b))
    .slice(0, MAX_CANDIDATES)
    .map((name) => `${typedParent}${name}/`);
}
