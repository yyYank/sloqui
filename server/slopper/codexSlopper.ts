import { ASK_TIMEOUT_MS, type Exec, type Slopper } from "./slopper";

type CodexEvent = {
  type?: string;
  thread_id?: string;
  message?: string;
  item?: { type?: string; text?: string };
};

function parseEvents(stdout: string): CodexEvent[] {
  return stdout
    .split("\n")
    .filter((line) => line.trim() !== "")
    .flatMap((line) => {
      try {
        return [JSON.parse(line) as CodexEvent];
      } catch {
        return [];
      }
    });
}

export function createCodexSlopper(exec: Exec): Slopper {
  return {
    async ask(session, prompt, options = {}) {
      // 最初は fork して、元の作業セッションには書き込まない。2 回目からは fork した先を resume する
      const [subcommand, id] = session.forkedSessionId
        ? ["resume", session.forkedSessionId]
        : ["fork", session.sessionId];
      // fork と resume には -s がないので、設定で読み取り専用の sandbox にする
      const { stdout } = await exec(
        "codex",
        ["exec", subcommand, "--json", "-c", 'sandbox_mode="read-only"', id, "-"],
        // 指示文は stdin で渡す（- は stdin から読む指定）
        { cwd: session.cwd, stdin: prompt, timeoutMs: ASK_TIMEOUT_MS, ...(options.env && { env: options.env }) },
      );
      const events = parseEvents(stdout);
      const reply = events.filter((e) => e.item?.type === "agent_message").at(-1)?.item?.text;
      if (!reply) {
        const error = events.find((e) => e.type === "error")?.message;
        throw new Error(error ?? "Codex から返事がありませんでした");
      }
      const started = events.find((e) => e.type === "thread.started")?.thread_id;
      return { reply, sessionId: started ?? id };
    },
  };
}
