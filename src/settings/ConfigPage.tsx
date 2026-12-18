import { Plus, Save, X } from "lucide-react";
import { useEffect, useState } from "react";
import { type EnvRow, toEnv, toRows } from "./envRows";

type Settings = { dump: { env: Record<string, string> } };

// sloqui の設定。いまは slop dump で CLI を動かすときに足す環境変数だけ
export function ConfigPage() {
  const [rows, setRows] = useState<EnvRow[] | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void fetch("/api/settings")
      .then((res) => res.json() as Promise<Settings>)
      .then((settings) => setRows(toRows(settings.dump.env)))
      .catch(() => setError("設定を読み込めませんでした"));
  }, []);

  function update(next: EnvRow[]) {
    setRows(next);
    setNotice(null);
  }

  async function save() {
    if (!rows) {
      return;
    }
    setError(null);
    const res = await fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dump: { env: toEnv(rows) } }),
    }).catch(() => null);
    const body: Settings & { error?: string } = res ? await res.json() : { error: "サーバーにつながりません" };
    if (!res?.ok) {
      setError(body.error ?? "保存できませんでした");
      return;
    }
    setRows(toRows(body.dump.env));
    setNotice("保存しました");
  }

  return (
    <main className="analysis config">
      <header>
        <span className="brand">
          <img src="/favicon.png" alt="" width={16} height={16} />
          sloqui
        </span>
        <h1>設定</h1>
      </header>
      <section>
        <h2>slop dump の環境変数</h2>
        <p className="hint">
          slop dump で claude・codex を動かすときに、ここの環境変数を足します。フックの側でこの変数を見て、slop dump
          のときだけ外すガードを決められます。値は data/settings.json に平文で保存するので、TOKEN・SECRET・KEY
          を含む名前と、PATH・HOME は使えません。
        </p>
        {rows === null ? (
          <p className="hint">読み込んでいます…</p>
        ) : (
          <>
            <ul className="env-rows">
              {rows.map((row, i) => (
                <li key={i}>
                  <input
                    aria-label="名前"
                    placeholder="SLOP_DUMP"
                    value={row.name}
                    spellCheck={false}
                    onChange={(e) => update(rows.map((r, j) => (j === i ? { ...r, name: e.target.value } : r)))}
                  />
                  <input
                    aria-label="値"
                    placeholder="1"
                    value={row.value}
                    spellCheck={false}
                    onChange={(e) => update(rows.map((r, j) => (j === i ? { ...r, value: e.target.value } : r)))}
                  />
                  <button
                    type="button"
                    aria-label={`${row.name || "この行"} を外す`}
                    onClick={() => update(rows.filter((_, j) => j !== i))}
                  >
                    <X size={14} />
                  </button>
                </li>
              ))}
              {rows.length === 0 && <li className="hint">環境変数はありません</li>}
            </ul>
            <div className="config-actions">
              <button type="button" onClick={() => update([...rows, { name: "", value: "" }])}>
                <Plus size={14} />
                環境変数を足す
              </button>
              <button type="button" onClick={save}>
                <Save size={14} />
                保存する
              </button>
            </div>
          </>
        )}
        {error && <p className="error">{error}</p>}
        {notice && <p className="hint">{notice}</p>}
      </section>
    </main>
  );
}
