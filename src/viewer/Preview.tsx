import { useEffect, useMemo, useRef, useState } from "react";
import { annotateHtmlLines } from "../prompt/annotateHtmlLines";
import { type HighlightMessage, type HighlightRange, type PickMessage, withLinePicker } from "../prompt/linePicker";
import { isMarp, markdownToSlides } from "../slides/markdownToSlides";

type Props = {
  path: string;
  source: string;
  html: string;
  onPick: (picked: Omit<PickMessage, "type">) => void;
  // コメント済みの範囲。表示の中でハイライトする
  highlights: HighlightRange[];
};

// 選んだファイルを iframe に表示する。md は通常表示とスライド表示を切り替えられる
export function Preview({ path, source, html, onPick, highlights }: Props) {
  const isMarkdown = /\.md$/i.test(path);
  const [slide, setSlide] = useState(() => isMarkdown && isMarp(source));
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const shown = useMemo(() => {
    // スライドは元の行に戻せないので、コメントは通常表示でだけ付けられる
    if (slide) {
      return markdownToSlides(source);
    }
    // md は HTML にするときに行番号を付けてある。HTML は元の文字列に行番号を書き足す
    return withLinePicker(isMarkdown ? html : annotateHtmlLines(html));
  }, [slide, source, html, isMarkdown]);

  // iframe は sandbox で origin を持たないので、送り先は "*" にするしかない。送るのは行番号と短い文字だけ
  function sendHighlights() {
    const message: HighlightMessage = { type: "sloqui:highlight", ranges: highlights };
    iframeRef.current?.contentWindow?.postMessage(message, "*");
  }

  useEffect(sendHighlights, [highlights]);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      // 表示中の iframe から届いたものだけを受け取る
      if (e.source !== iframeRef.current?.contentWindow || e.data?.type !== "sloqui:pick") {
        return;
      }
      const { line, endLine, text } = e.data as PickMessage;
      if (Number.isInteger(line) && Number.isInteger(endLine)) {
        onPick({ line, endLine, text: String(text) });
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [onPick]);

  return (
    <div className="preview-pane">
      {isMarkdown && (
        <div className="preview-toolbar">
          <button type="button" className={slide ? "" : "active"} onClick={() => setSlide(false)}>
            通常
          </button>
          <button type="button" className={slide ? "active" : ""} onClick={() => setSlide(true)}>
            スライド
          </button>
        </div>
      )}
      {/* AI が書いた HTML は信用しない。allow-same-origin を付けないので、中のスクリプトは sloqui の画面や API に触れない */}
      <iframe
        ref={iframeRef}
        className="preview"
        title={path}
        sandbox="allow-scripts"
        srcDoc={shown}
        // 表示を作り直すと印が消えるので、読み込み終わるたびに送り直す
        onLoad={sendHighlights}
      />
    </div>
  );
}
