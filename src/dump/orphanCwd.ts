// POST /api/dump の返事
export type DumpReply = { path?: string; error?: string; confirmCwd?: string };

// セッションを動かしていたフォルダ（cwd）が消えていたとき、代わりのフォルダで動かしてよいかを聞く文。
// 聞かなくてよい返事なら null
export function orphanCwdConfirm(reply: DumpReply): string | null {
  if (reply.path || !reply.confirmCwd) {
    return null;
  }
  return `${reply.error ?? ""}\n\n代わりに次のフォルダで動かします。よいですか？\n${reply.confirmCwd}`;
}
