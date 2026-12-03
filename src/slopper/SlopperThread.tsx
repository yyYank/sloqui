import { useState } from "react";

export type ThreadMessage = {
  from: "you" | "slopper";
  text: string;
};

export type Thread = {
  messages: ThreadMessage[];
  pending: boolean;
  error?: string;
};

type Props = {
  thread: Thread;
  onAsk: (followUp?: string) => void;
};

// コメントについて、ドキュメントを書いたセッション（Slopper）とやり取りする
export function SlopperThread({ thread, onAsk }: Props) {
  const [followUp, setFollowUp] = useState("");
  const asked = thread.messages.length > 0;

  function send() {
    if (!followUp.trim()) {
      return;
    }
    onAsk(followUp);
    setFollowUp("");
  }

  return (
    <div className="slopper-thread">
      {thread.messages.map((message, i) => (
        <p key={i} className={`thread-message ${message.from}`}>
          <span className="thread-from">{message.from === "you" ? "あなた" : "Slopper"}</span>
          {message.text}
        </p>
      ))}
      {thread.pending && <p className="hint">Slopper が考えています…</p>}
      {thread.error && <p className="error">{thread.error}</p>}
      {!thread.pending &&
        (asked ? (
          <div className="thread-reply">
            <textarea
              rows={2}
              placeholder="続けて聞く（⌘ + Enter で送る）"
              value={followUp}
              onChange={(e) => setFollowUp(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault();
                  send();
                }
              }}
            />
            <button type="button" onClick={send} disabled={!followUp.trim()}>
              送る
            </button>
          </div>
        ) : (
          <button type="button" className="ask-button" onClick={() => onAsk()}>
            Slopper に聞く
          </button>
        ))}
    </div>
  );
}
