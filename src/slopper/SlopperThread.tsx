import { MessageCircleQuestion, Send } from "lucide-react";
import { useState } from "react";
import { renderMarkdown } from "../markdown/markdownToHtml";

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
      {thread.messages.map((message, i) =>
        message.from === "you" ? (
          <div key={i} className="thread-message you">
            <span className="thread-from">あなた</span>
            {message.text}
          </div>
        ) : (
          <div key={i} className="thread-message slopper">
            <span className="thread-from">Slopper</span>
            {/* Slopper の返事は md で書かれてくるので、消毒した HTML にして表示する */}
            <div className="markdown" dangerouslySetInnerHTML={{ __html: renderMarkdown(message.text) }} />
          </div>
        ),
      )}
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
              <Send size={14} />
              送る
            </button>
          </div>
        ) : (
          <button type="button" className="ask-button" onClick={() => onAsk()}>
            <MessageCircleQuestion size={14} />
            Slopper に聞く
          </button>
        ))}
    </div>
  );
}
