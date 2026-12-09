import { ASK_TIMEOUT_MS, type Exec, type Slopper, withAnswerOnly } from "./slopper";

// 調べて答えるのに要る、ファイルを書き換えない道具だけを渡す
const READ_ONLY_TOOLS = "Read,Grep,Glob,WebSearch";
// -p では許可を求められないので、許可の要る WebSearch は先に許可しておく
const PRE_ALLOWED_TOOLS = "WebSearch";

type ClaudeResult = { result?: string; session_id?: string; is_error?: boolean };

export function createClaudeSlopper(exec: Exec): Slopper {
  return {
    async ask(session, prompt) {
      // 最初は fork して、元の作業セッションには書き込まない。2 回目からは fork した先で続ける
      const resume = session.forkedSessionId
        ? ["--resume", session.forkedSessionId]
        : ["--resume", session.sessionId, "--fork-session"];
      const { stdout } = await exec(
        "claude",
        ["-p", ...resume, "--output-format", "json", "--tools", READ_ONLY_TOOLS, "--allowedTools", PRE_ALLOWED_TOOLS],
        // 指示文は stdin で渡す。argv に入れると - で始まる文がオプションと読まれる
        { cwd: session.cwd, stdin: withAnswerOnly(prompt), timeoutMs: ASK_TIMEOUT_MS },
      );
      const result = JSON.parse(stdout) as ClaudeResult;
      if (result.is_error || typeof result.result !== "string" || !result.session_id) {
        throw new Error(result.result || "Claude Code から返事がありませんでした");
      }
      return { reply: result.result, sessionId: result.session_id };
    },
  };
}
