import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AgentIcon } from "./AgentIcon";
import { moveSelection } from "./moveSelection";
import { SessionPreviewDialog } from "./SessionPreviewDialog";
import { keepMonth, monthLabel, recentSessionsUrl, type SessionSummary, sessionRow } from "./sessionRow";

type Props = {
  // 開いているフォルダ。開いていなければ slop dump できない
  folder: string | null;
  // 保存した slop dump の path
  onDumped: (path: string) => void;
};

// 過去のセッションを選び、引き継ぎの文書（slop dump）を書いてもらう入口
export function SlopDump({ folder, onDumped }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  // 選んだ月（YYYY-MM）。空は「すべての月」
  const [month, setMonth] = useState("");
  // セッションを始めた月の一覧。取り直している間は、前の一覧を出しておく
  const [months, setMonths] = useState<string[]>([]);
  const [sessions, setSessions] = useState<SessionSummary[] | null>(null);
  const [chosen, setChosen] = useState<SessionSummary | null>(null);
  // 選んだセッションの会話をプレビューで見ているか。閉じても選んだ状態は残す
  const [previewing, setPreviewing] = useState(false);
  const [dir, setDir] = useState(folder ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // 打つのが速いと一覧の返事が前後するので、最後に打った分の返事だけを使う
  const latestRequest = useRef(0);
  // 押したすぐあとにもう一度押されても、二重に作らない（state の反映を待たずに止める）
  const dumping = useRef(false);
  const list = useRef<HTMLUListElement>(null);

  useEffect(() => {
    setDir(folder ?? "");
  }, [folder]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const request = ++latestRequest.current;
    setSessions(null);
    void fetch(recentSessionsUrl(query, month))
      .then((res) => res.json())
      .then((body: { sessions: SessionSummary[]; months: string[] }) => {
        if (request !== latestRequest.current) {
          return;
        }
        setSessions(body.sessions);
        setMonths(body.months);
        // 語を変えて、選んでいた月が一覧から消えたら「すべての月」に戻す（一覧は取り直しになる）
        setMonth((current) => keepMonth(current, body.months));
      });
  }, [open, query, month]);

  const isChosen = (s: SessionSummary) => chosen?.agent === s.agent && chosen.sessionId === s.sessionId;

  function choose(s: SessionSummary) {
    setChosen(s);
    setPreviewing(true);
  }

  // 一覧か絞り込みの欄にいるとき、上下のキーで前後のセッションを選び、プレビューも切り替える
  function moveByKey(e: KeyboardEvent<HTMLDivElement>) {
    if (pending || !sessions) {
      return;
    }
    const next = moveSelection(sessions.findIndex(isChosen), sessions.length, e.key);
    const session = next === null ? undefined : sessions[next];
    if (next === null || !session) {
      return;
    }
    e.preventDefault();
    choose(session);
    const button = list.current?.children[next]?.querySelector("button");
    button?.scrollIntoView({ block: "nearest" });
    // 一覧の中を移っているときは、選んだ行に focus も移す。絞り込みの欄では打ち続けられるよう動かさない
    if (list.current?.contains(document.activeElement)) {
      button?.focus();
    }
  }

  async function dump() {
    if (!chosen || dumping.current) {
      return;
    }
    dumping.current = true;
    setPending(true);
    setError(null);
    const res = await fetch("/api/dump", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ agent: chosen.agent, sessionId: chosen.sessionId, dir }),
    }).catch(() => null);
    const body: { path?: string; error?: string } = res
      ? await res.json().catch(() => ({ error: "返事を読めませんでした" }))
      : { error: "サーバーにつながりません" };
    dumping.current = false;
    setPending(false);
    if (!body.path) {
      setError(body.error ?? "slop dump できませんでした");
      return;
    }
    setOpen(false);
    setChosen(null);
    onDumped(body.path);
  }

  if (!folder) {
    return (
      <button type="button" className="dump-toggle" disabled title="先にフォルダを開いてください">
        slop dump（フォルダを開くと使えます）
      </button>
    );
  }

  return (
    <section className="slop-dump">
      <button type="button" className="dump-toggle" onClick={() => setOpen((o) => !o)} disabled={pending}>
        {open ? "slop dump を閉じる" : "過去のセッションから slop dump する"}
      </button>
      {open && (
        <div className="dump-panel" onKeyDown={moveByKey}>
          <input
            type="search"
            placeholder="記録に出てくる語で絞り込む"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            disabled={pending}
          />
          <select
            className="dump-month"
            aria-label="始めた月で絞り込む"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            disabled={pending}
          >
            <option value="">すべての月</option>
            {months.map((m) => (
              <option key={m} value={m}>
                {monthLabel(m)}
              </option>
            ))}
          </select>
          {sessions === null ? (
            <p className="hint">セッションを探しています…</p>
          ) : sessions.length === 0 ? (
            <p className="hint">セッションが見つかりませんでした</p>
          ) : (
            <ul className="dump-sessions" ref={list}>
              {sessions.map((s) => {
                const row = sessionRow(s);
                return (
                  <li key={`${s.agent}:${s.sessionId}`}>
                    <button
                      type="button"
                      className={isChosen(s) ? "active" : ""}
                      onClick={() => choose(s)}
                      disabled={pending}
                      title={`${s.cwd}\n${s.sessionId}`}
                    >
                      <span className="dump-agent">
                        <AgentIcon agent={s.agent} />
                        {row.agent} · {row.folder}
                      </span>
                      <span className="dump-prompt">{row.prompt}</span>
                      <span className="hint">{row.time}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <label className="dump-dir">
            <span className="hint">dump 先（開いているフォルダかその下）</span>
            <input
              type="text"
              value={dir}
              spellCheck={false}
              onChange={(e) => setDir(e.target.value)}
              disabled={pending}
            />
          </label>
          <button type="button" onClick={dump} disabled={!chosen || pending}>
            {pending ? "slop dump を書いてもらっています…（数分かかることがあります）" : "slop dump する"}
          </button>
          {error && <p className="error">{error}</p>}
          {/* slop dump を待っている間は、プレビューを開かない。開いたまま別のセッションを選ぶと、その会話に切り替える */}
          {/* 左の一覧（.file-list）の CSS が応答の箇条書きなどにかからないよう、body の直下に出す */}
          {previewing &&
            chosen &&
            !pending &&
            createPortal(
              <SessionPreviewDialog session={chosen} query={query} onClose={() => setPreviewing(false)} />,
              document.body,
            )}
        </div>
      )}
    </section>
  );
}
