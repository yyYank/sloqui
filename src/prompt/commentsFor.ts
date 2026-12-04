// 選んでいるファイルへのコメントだけを取り出す。ほかのファイルのコメントや会話は出さない
export function commentsFor<T extends { absolutePath: string }>(comments: T[], absolutePath: string | undefined): T[] {
  return comments.filter((c) => c.absolutePath === absolutePath);
}
