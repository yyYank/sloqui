import { spawn } from "node:child_process";
import type { Exec } from "./slopper";

// codex は作業のログを stderr に大量に出す。全部を抱えるとメモリを使い切るので、エラーの表示に使う末尾だけを残す
const STDERR_TAIL_BYTES = 64 * 1024;

// シェルは通さず、コマンドと引数を分けたまま動かす。指示文は stdin で渡す
export const execWithStdin: Exec = (command, args, { cwd, stdin, timeoutMs, env }) =>
  new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, env: { ...process.env, ...env } });
    const stdoutChunks: Buffer[] = [];
    let stderrTail = Buffer.alloc(0);
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill();
    }, timeoutMs);

    child.stdout.on("data", (chunk: Buffer) => stdoutChunks.push(chunk));
    child.stderr.on("data", (chunk: Buffer) => {
      stderrTail = Buffer.concat([stderrTail, chunk]).subarray(-STDERR_TAIL_BYTES);
    });
    // 入力を読まずに終わるコマンドへ書き込むと EPIPE になる。結果は終了コードで判定するので無視する
    child.stdin.on("error", () => {});

    child.on("error", (error) => {
      clearTimeout(timer);
      reject(new Error(`${error.message}\n${stderrTail.toString()}`));
    });
    child.on("close", (code, signal) => {
      clearTimeout(timer);
      if (timedOut) {
        reject(new Error(`タイムアウトしました（${Math.round(timeoutMs / 1000)}秒）`));
        return;
      }
      if (code !== 0) {
        const reason = signal ? `signal ${signal}` : `exit code ${code}`;
        reject(new Error(`${command} が失敗しました（${reason}）\n${stderrTail.toString()}`));
        return;
      }
      resolve({ stdout: Buffer.concat(stdoutChunks).toString() });
    });
    child.stdin.end(stdin);
  });
