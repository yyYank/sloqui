import type { Comment } from "./CommentPanel";

// サーバーに保存する形。返事待ちやエラーは、そのときの画面の状態なので残さない
export type SavedComment = Omit<Comment, "thread"> & { messages: Comment["thread"]["messages"] };

export function toSaved({ thread, ...rest }: Comment): SavedComment {
  return { ...rest, messages: thread.messages };
}

export function fromSaved({ messages, ...rest }: SavedComment): Comment {
  return { ...rest, thread: { messages, pending: false } };
}
