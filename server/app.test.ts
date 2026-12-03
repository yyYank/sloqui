import { describe, expect, it } from "vitest";
import { createApp } from "./app";

describe("app", () => {
  // サーバーが起動していることを画面から確認できる
  it("GET /api/health で ok を返す", async () => {
    const res = await createApp().request("/api/health");

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok" });
  });
});
