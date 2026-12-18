import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { JsonSettingsStore, parseSettings } from "./settingsStore";

describe("JsonSettingsStore", () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "sloqui-settings-"));
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  // まだ保存していなければ、足す環境変数のない設定を返す
  it("保存がなければ初期値を返す", async () => {
    expect(await new JsonSettingsStore(join(dir, "settings.json")).get()).toEqual({ dump: { env: {} } });
  });

  // サーバーを再起動しても（別のインスタンスでも）同じ設定を読める
  it("保存した設定を、作り直したストアからも読める", async () => {
    const file = join(dir, "settings.json");
    await new JsonSettingsStore(file).set({ dump: { env: { SLOP_DUMP: "1" } } });

    expect(await new JsonSettingsStore(file).get()).toEqual({ dump: { env: { SLOP_DUMP: "1" } } });
  });
});

describe("parseSettings", () => {
  // 環境変数として使える名前と、文字列の値だけを受け付ける
  it("環境変数の名前と値を受け付ける", () => {
    expect(parseSettings({ dump: { env: { SLOP_DUMP: "1", _x2: "" } } })).toEqual({
      dump: { env: { SLOP_DUMP: "1", _x2: "" } },
    });
  });

  // 名前の形が違うもの・値が文字列でないもの・形の違う本文は断る
  it.each([
    ["数字で始まる名前", { dump: { env: { "1A": "x" } } }],
    ["記号を含む名前", { dump: { env: { "A-B": "x" } } }],
    ["文字列でない値", { dump: { env: { A: 1 } } }],
    ["env が配列", { dump: { env: ["A"] } }],
    ["dump がない", {}],
  ])("%sは断る", (_label, body) => {
    expect(parseSettings(body)).toBeUndefined();
  });

  // 平文で保存するので、秘密情報らしい名前は断る
  it.each(["GITHUB_TOKEN", "CLIENT_SECRET", "API_KEY"])("秘密情報らしい名前（%s）は断る", (name) => {
    expect(parseSettings({ dump: { env: { [name]: "x" } } })).toBeUndefined();
  });

  // CLI が見つからなくなったり、別の設定で動いたりしないよう、PATH と HOME は差し替えさせない
  it.each(["PATH", "HOME"])("%s は断る", (name) => {
    expect(parseSettings({ dump: { env: { [name]: "/tmp" } } })).toBeUndefined();
  });
});
