import { Check, Copy, Trash2, X } from "lucide-react";
import { useState } from "react";
import { SlopperThread, type Thread } from "../slopper/SlopperThread";
import { buildPrompt, type LineComment } from "./buildPrompt";

export type PickedLine = {
  // 画面に出す、フォルダからの相対 path
  path: string;
  // プロンプトに書く絶対 path
  absolutePath: string;
  line: number;
  endLine: number;
  text: string;
};

export type Comment = PickedLine & {
  id: number;
  body: string;
  thread: Thread;
};

type Props = {
  picked: PickedLine | null;
  comments: Comment[];
  onAdd: (body: string) => void;
  onCancel: () => void;
  onRemove: (id: number) => void;
  onClear: () => void;
  onAsk: (id: number, followUp?: string) => void;
};

function lineLabel({ path, line, endLine }: { path: string; line: number; endLine: number }): string {
  return endLine > line ? `${path}:${line}-${endLine}` : `${path}:${line}`;
}

// 表示した場所にコメントを付け、溜めたコメントをエージェントへのプロンプトにする
export function CommentPanel({ picked, comments, onAdd, onCancel, onRemove, onClear, onAsk }: Props) {
  const [body, setBody] = useState("");
  const [copied, setCopied] = useState(false);
  const prompt = buildPrompt(
    comments.map((c): LineComment => ({ path: c.absolutePath, line: c.line, endLine: c.endLine, body: c.body })),
  );

  function add() {
    if (!body.trim()) {
      return;
    }
    onAdd(body);
    setBody("");
  }

  async function copy() {
    await navigator.clipboard.writeText(prompt);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <aside className="comment-panel">
      {picked ? (
        <div className="comment-form">
          <p className="comment-target">{lineLabel(picked)}</p>
          {picked.text && <blockquote>{picked.text}</blockquote>}
          <textarea
            autoFocus
            rows={4}
            placeholder="この箇所へのコメント（⌘ + Enter で追加）"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                add();
              }
            }}
          />
          <div className="comment-actions">
            <button type="button" onClick={add} disabled={!body.trim()}>
              追加
            </button>
            <button type="button" onClick={onCancel}>
              やめる
            </button>
          </div>
        </div>
      ) : (
        <p className="hint">表示の中の段落や見出しをクリックすると、その行にコメントできます</p>
      )}

      {comments.length > 0 && (
        <>
          <ul className="comments">
            {comments.map((c) => (
              <li key={c.id}>
                <div className="comment-target">
                  {lineLabel(c)}
                  <button type="button" onClick={() => onRemove(c.id)} title="消す">
                    <X size={14} />
                  </button>
                </div>
                <p>{c.body}</p>
                <SlopperThread thread={c.thread} onAsk={(followUp) => onAsk(c.id, followUp)} />
              </li>
            ))}
          </ul>
          <div className="comment-actions">
            <button type="button" onClick={copy}>
              {copied ? <Check size={14} /> : <Copy size={14} />}
              {copied ? "コピーしました" : "プロンプトをコピー"}
            </button>
            <button type="button" onClick={onClear}>
              <Trash2 size={14} />
              全部消す
            </button>
          </div>
          <pre className="prompt-preview">{prompt}</pre>
        </>
      )}
    </aside>
  );
}
