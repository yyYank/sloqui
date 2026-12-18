import { useEffect, useRef, useState } from "react";
import { AgentIcon } from "./AgentIcon";
import { highlight } from "./highlight";
import { type SessionSummary, sessionRow } from "./sessionRow";

type Turn = { role: "user" | "assistant"; text: string; at: string; truncated?: boolean };

type Preview = { cwd: string; head: Turn[]; tail: Turn[]; omitted: boolean };

type Props = {
  session: SessionSummary;
  // 絞り込みの語。プレビューの中で目立たせる
  query: string;
  onClose: () => void;
};

const ROLE_LABEL: Record<Turn["role"], string> = { user: "指示", assistant: "応答" };

function formatAt(iso: string): string {
  return iso
    ? new Date(iso).toLocaleString("ja-JP", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })
    : "";
}

// AI の出力は外から来た文章なので、HTML として差し込まず、文字のまま出す
function Highlighted({ text, query }: { text: string; query: string }) {
  return (
    <>
      {highlight(text, query).map((segment, i) =>
        segment.hit ? <mark key={i}>{segment.text}</mark> : <span key={i}>{segment.text}</span>,
      )}
    </>
  );
}

function Turns({ turns, query }: { turns: Turn[]; query: string }) {
  return (
    <>
      {turns.map((turn, i) => (
        <li key={i} className={`preview-turn ${turn.role}`}>
          <span className="preview-turn-label">
            {ROLE_LABEL[turn.role]} ／ {formatAt(turn.at)}
          </span>
          <p>
            <Highlighted text={turn.text} query={query} />
            {turn.truncated && <span className="hint">…（以下を省いています）</span>}
          </p>
        </li>
      ))}
    </>
  );
}

// slop dump する前に、選んだセッションの指示と応答の履歴を確かめるダイアログ
export function SessionPreviewDialog({ session, query, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const row = sessionRow(session);

  // 一覧を順に押しながら見比べられるよう、画面を覆わないモーダルでない形で開く。
  // モーダルでない dialog は Esc で閉じないので、自分で閉じる
  useEffect(() => {
    dialog.current?.show();
    const closeOnEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        dialog.current?.close();
      }
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, []);

  useEffect(() => {
    // 選ぶのが速くて返事が前後しても、最後に選んだ分だけを出す
    let latest = true;
    setPreview(null);
    setError(null);
    const params = new URLSearchParams({ agent: session.agent, sessionId: session.sessionId });
    void fetch(`/api/sessions/preview?${params}`)
      .then(async (res) => {
        const body = await res.json();
        if (!latest) {
          return;
        }
        if (res.ok) {
          setPreview(body as Preview);
        } else {
          setError((body as { error?: string }).error ?? "会話を読めませんでした");
        }
      })
      .catch(() => latest && setError("サーバーにつながりません"));
    return () => {
      latest = false;
    };
  }, [session.agent, session.sessionId]);

  return (
    <dialog ref={dialog} className="session-preview" onClose={onClose}>
      <header>
        <div>
          <strong className="dump-agent">
            <AgentIcon agent={session.agent} />
            {row.agent} ／ {row.time}
          </strong>
          <p className="hint">{preview?.cwd || session.cwd}</p>
          <p className="hint">sessionId：{session.sessionId}</p>
        </div>
        <button type="button" onClick={() => dialog.current?.close()}>
          閉じる（Esc）
        </button>
      </header>
      {error ? (
        <p className="error">{error}</p>
      ) : preview === null ? (
        <p className="hint">会話を読み込んでいます…</p>
      ) : (
        <ol className="preview-turns">
          <Turns turns={preview.head} query={query} />
          {preview.omitted && <li className="preview-omitted">間のやりとりを省いています</li>}
          <Turns turns={preview.tail} query={query} />
          {preview.head.length + preview.tail.length === 0 && <li className="hint">指示と応答がありません</li>}
        </ol>
      )}
    </dialog>
  );
}
