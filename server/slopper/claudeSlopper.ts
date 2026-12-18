import { ASK_TIMEOUT_MS, type Exec, type Slopper } from "./slopper";

// 調べて答えるのに要る、ファイルを書き換えない道具だけを渡す
const READ_ONLY_TOOLS = "Read,Grep,Glob,WebSearch";
// -p では許可を求められないので、許可の要る WebSearch は先に許可しておく
const PRE_ALLOWED_TOOLS = "WebSearch";

type ClaudeResult = { result?: string; session_id?: string; is_error?: boolean };

export function createClaudeSlopper(exec: Exec): Slopper {
  return {
    async ask(session, prompt, options = {}) {
      // 最初は fork して、元の作業セッションには書き込まない。2 回目からは fork した先で続ける
      const resume = session.forkedSessionId
        ? ["--resume", session.forkedSessionId]
        : ["--resume", session.sessionId, "--fork-session"];
      // 書いてよいファイルがあれば、そのファイルへの Write だけを許す。
      // 許していない操作は、ユーザーの設定の許可モードによらず、聞かずに断るモード（dontAsk）にする。
      // 許可の規則では、// で始まる path がファイルシステムの絶対 path になる。
      // Write(path) の規則はどのファイルにも当てはまらないので、Write も含めてファイルを書くツールに当てはまる Edit(path) で書く
      const tools = options.writableFile
        ? [
            "--tools",
            `${READ_ONLY_TOOLS},Write`,
            "--allowedTools",
            `${PRE_ALLOWED_TOOLS},Edit(/${options.writableFile})`,
            "--permission-mode",
            "dontAsk",
          ]
        : ["--tools", READ_ONLY_TOOLS, "--allowedTools", PRE_ALLOWED_TOOLS];
      const { stdout } = await exec(
        "claude",
        ["-p", ...resume, "--output-format", "json", ...tools],
        // 指示文は stdin で渡す。argv に入れると - で始まる文がオプションと読まれる
        { cwd: session.cwd, stdin: prompt, timeoutMs: ASK_TIMEOUT_MS, ...(options.env && { env: options.env }) },
      );
      const result = JSON.parse(stdout) as ClaudeResult;
      if (result.is_error || typeof result.result !== "string" || !result.session_id) {
        throw new Error(result.result || "Claude Code から返事がありませんでした");
      }
      return { reply: result.result, sessionId: result.session_id };
    },
  };
}
