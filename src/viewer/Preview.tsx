import { useMemo, useState } from "react";
import { isMarp, markdownToSlides } from "../slides/markdownToSlides";

type Props = {
  path: string;
  source: string;
  html: string;
};

// 選んだファイルを iframe に表示する。md は通常表示とスライド表示を切り替えられる
export function Preview({ path, source, html }: Props) {
  const isMarkdown = /\.md$/i.test(path);
  const [slide, setSlide] = useState(() => isMarkdown && isMarp(source));
  // スライドにするのは重いので、切り替えたときだけ作る
  const slidesHtml = useMemo(() => (slide ? markdownToSlides(source) : null), [slide, source]);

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
      <iframe className="preview" title={path} sandbox="allow-scripts" srcDoc={slidesHtml ?? html} />
    </div>
  );
}
