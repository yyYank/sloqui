import { type CSSProperties, useEffect, useRef, useState } from "react";
import { AgentIcon } from "./AgentIcon";
import { renderMarkdown } from "../markdown/markdownToHtml";
import { highlightHtml } from "./highlight";
import { type SessionSummary, sessionRow } from "./sessionRow";

type Turn = { role: "user" | "assistant"; text: string; at: string; truncated?: boolean };

type Preview = { cwd: string; head: Turn[]; tail: Turn[]; omitted: boolean };

// 上から順にフェードインさせるときの、遅らせる順番の上限。それより後ろは同時に出す
const STAGGER_LIMIT = 10;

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

function Turns({ turns, query, offset }: { turns: Turn[]; query: string; offset: number }) {
  return (
    <>
      {turns.map((turn, i) => (
        <li
          key={i}
          className={`preview-turn ${turn.role}`}
          style={{ "--i": Math.min(offset + i, STAGGER_LIMIT) } as CSSProperties}
        >
          <span className="preview-turn-label">
            {ROLE_LABEL[turn.role]} ／ {formatAt(turn.at)}
          </span>
          {/* AI の出力は外から来た文章なので、Markdown を HTML にしたら消毒してから出す。語はその文字の部分だけで目立たせる */}
          <div
            className="preview-md"
            dangerouslySetInnerHTML={{ __html: highlightHtml(renderMarkdown(turn.text), query) }}
          />
          {turn.truncated && <p className="hint">…（以下を省いています）</p>}
        </li>
      ))}
    </>
  );
}

// slop dump する前に、選んだセッションの指示と応答の履歴を確かめるダイアログ
export function SessionPreviewDialog({ session, query, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  // 表示している会話。切り替え中も前の会話を消さずに残し、ちらつかせない
  const [preview, setPreview] = useState<(Preview & { id: string }) | null>(null);
  const [loading, setLoading] = useState(true);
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
    setLoading(true);
    setError(null);
    const id = `${session.agent}:${session.sessionId}`;
    const params = new URLSearchParams({ agent: session.agent, sessionId: session.sessionId });
    void fetch(`/api/sessions/preview?${params}`)
      .then(async (res) => {
        const body = await res.json();
        if (!latest) {
          return;
        }
        setLoading(false);
        if (res.ok) {
          setPreview({ ...(body as Preview), id });
        } else {
          setError((body as { error?: string }).error ?? "会話を読めませんでした");
        }
      })
      .catch(() => {
        if (latest) {
          setLoading(false);
          setError("サーバーにつながりません");
        }
      });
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
          <p className="hint">{session.cwd}</p>
          <p className="hint">sessionId：{session.sessionId}</p>
        </div>
        <button type="button" onClick={() => dialog.current?.close()}>
          閉じる（Esc）
        </button>
        {loading && <div className="preview-loading" role="progressbar" aria-label="会話を読み込んでいます" />}
      </header>
      {error ? (
        <p className="error">{error}</p>
      ) : preview === null ? (
        <p className="hint">会話を読み込んでいます…</p>
      ) : (
        // 会話が替わったら作り直して、フェードインをやり直す
        <ol key={preview.id} className={`preview-turns${loading ? " loading" : ""}`}>
          <Turns turns={preview.head} query={query} offset={0} />
          {preview.omitted && <li className="preview-omitted">間のやりとりを省いています</li>}
          <Turns turns={preview.tail} query={query} offset={preview.head.length} />
          {preview.head.length + preview.tail.length === 0 && <li className="hint">指示と応答がありません</li>}
        </ol>
      )}
    </dialog>
  );
}
