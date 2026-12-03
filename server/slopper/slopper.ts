export type SlopperSession = {
  sessionId: string;
  cwd: string;
  // sloqui が fork して話しているセッション。まだ話していなければない
  forkedSessionId?: string;
};

export type SlopperReply = {
  reply: string;
  // 次の会話を続けるセッション（fork した先）
  sessionId: string;
};

// ドキュメントを書いたセッション（Slopper）に話しかけ、返事をもらう
export type Slopper = {
  ask: (session: SlopperSession, prompt: string) => Promise<SlopperReply>;
};

export type Exec = (
  command: string,
  args: string[],
  options: { cwd: string; stdin: string; timeoutMs: number },
) => Promise<{ stdout: string }>;

// 返事に時間がかかっても、止まったままにはしない
export const ASK_TIMEOUT_MS = 5 * 60 * 1000;

// 元の作業セッションの続きとして動くので、ファイルを書き換えず答えるだけにしてもらう
export function withAnswerOnly(prompt: string): string {
  return `sloqui から、あなたが書いたドキュメントへの質問・コメントが届きました。ファイルは編集せず、回答だけしてください。\n\n${prompt}`;
}
