import { describe, expect, it } from "vitest";
import { execWithStdin } from "./exec";

describe("execWithStdin", () => {
  // 指示文を stdin で渡し、出力を受け取る
  it("stdin で渡した文字列を、コマンドの出力として受け取る", async () => {
    const { stdout } = await execWithStdin("cat", [], { cwd: "/", stdin: "-p から始まる文", timeoutMs: 5000 });

    expect(stdout).toBe("-p から始まる文");
  });

  // 足す環境変数を渡すと、いまの環境変数に足して動かす
  it("env で渡した環境変数を、いまの環境変数に足して動かす", async () => {
    const { stdout } = await execWithStdin("sh", ["-c", 'printf "%s %s" "$SLOQUI_TEST" "$HOME"'], {
      cwd: "/",
      stdin: "",
      timeoutMs: 5000,
      env: { SLOQUI_TEST: "dump" },
    });

    expect(stdout).toBe(`dump ${process.env.HOME}`);
  });

  // 失敗したときは、終了コードと stderr を含めて知らせる
  it("0 以外で終わったら失敗にする", async () => {
    await expect(
      execWithStdin("sh", ["-c", "echo だめ >&2; exit 3"], { cwd: "/", stdin: "", timeoutMs: 5000 }),
    ).rejects.toThrow(/exit code 3[\s\S]*だめ/);
  });

  // 返事が来ないまま止まっても、時間が来たら打ち切る
  it("時間を過ぎたら打ち切って失敗にする", async () => {
    await expect(execWithStdin("sleep", ["5"], { cwd: "/", stdin: "", timeoutMs: 100 })).rejects.toThrow(
      "タイムアウト",
    );
  });
});
