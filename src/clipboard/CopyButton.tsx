import { Check, Copy } from "lucide-react";
import { useState } from "react";

// 文字をクリップボードにコピーし、少しのあいだチェックの印に変える
export function CopyButton({ text, title }: { text: string; title: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <button type="button" onClick={copy} title={title}>
      {copied ? <Check size={12} /> : <Copy size={12} />}
    </button>
  );
}
