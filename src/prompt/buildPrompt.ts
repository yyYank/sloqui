export type LineComment = {
  path: string;
  line: number;
  endLine: number;
  body: string;
};

function header({ path, line, endLine }: LineComment): string {
  if (endLine > line) {
    return `${path}:${line}-${endLine} この${line}〜${endLine}行目について`;
  }
  return `${path}:${line} この${line}行目について`;
}

// コメントを、コーディングエージェントにそのまま渡せる指示文にする。
// どのファイルの何行目の話かを先頭に書き、エージェントが元の場所を開けるようにする
export function buildPrompt(comments: LineComment[]): string {
  return [...comments]
    .sort((a, b) => a.path.localeCompare(b.path) || a.line - b.line)
    .map((comment) => `${header(comment)}\n${comment.body.trim()}`)
    .join("\n\n");
}
