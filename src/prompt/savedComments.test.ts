import { describe, expect, it } from "vitest";
import type { Comment } from "./CommentPanel";
import { fromSaved, toSaved } from "./savedComments";

const base = {
  id: 1,
  path: "plan.md",
  absolutePath: "/work/plan.md",
  line: 3,
  endLine: 4,
  text: "背景",
  body: "なぜ？",
};
const messages: Comment["thread"]["messages"] = [
  { from: "you", text: "なぜ？" },
  { from: "slopper", text: "理由は…" },
];

describe("savedComments", () => {
  // 保存するのはコメントと会話だけで、返事待ちやエラーの表示は保存しない
  it("toSaved は会話だけを残し、返事待ちとエラーを落とす", () => {
    expect(toSaved({ ...base, thread: { messages, pending: true, error: "失敗" } })).toEqual({ ...base, messages });
  });

  // 戻したコメントは、返事を待っていない状態で表示する
  it("fromSaved は返事を待っていない状態に戻す", () => {
    expect(fromSaved({ ...base, messages })).toEqual({ ...base, thread: { messages, pending: false } });
  });
});
