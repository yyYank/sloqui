// ~ と ~/ で始まる path を、ホームフォルダからの path にする
export function expandHome(path: string, home: string): string {
  if (path === "~") {
    return home;
  }
  if (path.startsWith("~/")) {
    return `${home}/${path.slice(2)}`;
  }
  return path;
}
