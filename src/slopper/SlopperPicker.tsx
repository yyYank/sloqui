import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";

type SlopperKind = "claude" | "codex";

type Candidate = {
  agent: SlopperKind;
  sessionId: string;
  cwd: string;
  lastMentionedAt: string;
  wrote: boolean;
};

type Linked = { agent: SlopperKind; sessionId: string; cwd: string };

const AGENT_LABEL: Record<SlopperKind, string> = { claude: "Claude Code", codex: "Codex" };

function folderName(cwd: string): string {
  return cwd.split("/").filter(Boolean).at(-1) ?? cwd;
}

function formatTime(iso: string): string {
  return iso ? new Date(iso).toLocaleString("ja-JP", { dateStyle: "short", timeStyle: "short" }) : "";
}

// 元の作業セッションの ID。手元で claude --resume などに使えるよう、全部をコピーできるようにする
function OriginId({ id }: { id: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    await navigator.clipboard.writeText(id);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className="session-id">
      <span className="session-heading">元のセッション ID</span>
      <code title={id}>{id.slice(0, 8)}…</code>
      <button type="button" onClick={copy} title="元のセッション ID をコピー">
        {copied ? <Check size={12} /> : <Copy size={12} />}
      </button>
    </div>
  );
}

// 表示中のファイルを書いたセッションを探し、話し相手として選ぶ
export function SlopperPicker({ path }: { path: string }) {
  const [linked, setLinked] = useState<Linked | null>(null);
  const [candidates, setCandidates] = useState<Candidate[] | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void fetch(`/api/sessions?path=${encodeURIComponent(path)}`)
      .then((res) => res.json())
      .then((body: { linked: Linked | null; candidates: Candidate[] }) => {
        setLinked(body.linked);
        setCandidates(body.candidates);
        // まだ選んでいなければ、候補をすぐ見せる
        setChoosing(body.linked === null);
      });
  }, [path]);

  async function choose(candidate: Candidate) {
    const res = await fetch("/api/sessions/link", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path, agent: candidate.agent, sessionId: candidate.sessionId }),
    });
    const body: { linked?: Linked; error?: string } = await res.json();
    if (!res.ok || !body.linked) {
      setError(body.error ?? "選べませんでした");
      return;
    }
    setError(null);
    setLinked(body.linked);
    setChoosing(false);
  }

  return (
    <section className="session-picker">
      <div className="session-current">
        <span className="session-heading">話し相手</span>
        {linked ? (
          <span title={`${linked.cwd}\n${linked.sessionId}`}>
            {AGENT_LABEL[linked.agent]} · {folderName(linked.cwd)}
          </span>
        ) : (
          <span className="hint">未選択</span>
        )}
        {linked && !choosing && (
          <button type="button" onClick={() => setChoosing(true)}>
            変える
          </button>
        )}
      </div>
      {linked && <OriginId id={linked.sessionId} />}
      {error && <p className="error">{error}</p>}
      {choosing &&
        (candidates === null ? (
          <p className="hint">セッションを探しています…</p>
        ) : candidates.length === 0 ? (
          <p className="hint">このファイルが出てくるセッションは見つかりませんでした</p>
        ) : (
          <ul className="session-candidates">
            {candidates.map((c) => (
              <li key={`${c.agent}:${c.sessionId}`}>
                <button type="button" onClick={() => choose(c)} title={`${c.cwd}\n${c.sessionId}`}>
                  <span>
                    {AGENT_LABEL[c.agent]} · {folderName(c.cwd)}
                    {c.wrote && <span className="wrote">書いた</span>}
                  </span>
                  <span className="hint">{formatTime(c.lastMentionedAt)}</span>
                </button>
              </li>
            ))}
          </ul>
        ))}
    </section>
  );
}
