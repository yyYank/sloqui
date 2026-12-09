export type PickMessage = {
  type: "sloqui:pick";
  line: number;
  endLine: number;
  text: string;
};

export type HighlightRange = {
  line: number;
  endLine: number;
  text: string;
};

export type HighlightMessage = {
  type: "sloqui:highlight";
  ranges: HighlightRange[];
};

// iframe の中で動くスクリプト。sandbox で親の画面には触れないので、postMessage で行番号だけを送る
function picker() {
  const style = document.createElement("style");
  style.textContent =
    "[data-sloqui-hover]{outline:2px solid #2563eb !important;outline-offset:2px;cursor:pointer}" +
    "[data-sloqui-commented]{background:rgba(250,204,21,.35) !important;box-shadow:inset 0 -2px #eab308}";
  document.documentElement.appendChild(style);

  // クリックした要素と、あとでハイライトする要素を同じ文字で見分けられるよう、文字の取り出し方をそろえる
  const snippet = (el: Element) => (el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 80);

  const find = (target: EventTarget | null) =>
    target instanceof Element ? target.closest<HTMLElement>("[data-sloqui-line]") : null;
  // リンクやチェックボックスは、元の HTML どおりに使えるようにする
  const isControl = (target: EventTarget | null) =>
    target instanceof Element && target.closest("a, button, input, label, select, summary, textarea") !== null;

  let hovered: HTMLElement | null = null;
  document.addEventListener(
    "mouseover",
    (e) => {
      hovered?.removeAttribute("data-sloqui-hover");
      hovered = isControl(e.target) ? null : find(e.target);
      hovered?.setAttribute("data-sloqui-hover", "");
    },
    true,
  );
  // iframe の中で開くと外のサイトは表示を断るので、リンクは新しいタブで開く。ページ内の移動はそのまま
  document.addEventListener(
    "click",
    (e) => {
      const link = e.target instanceof Element ? e.target.closest("a[href]") : null;
      if (link && !link.getAttribute("href")?.startsWith("#")) {
        link.setAttribute("target", "_blank");
        link.setAttribute("rel", "noopener noreferrer");
      }
    },
    true,
  );
  document.addEventListener(
    "click",
    (e) => {
      const el = find(e.target);
      if (!el || isControl(e.target)) {
        return;
      }
      const line = Number(el.dataset.sloquiLine);
      const message: PickMessage = {
        type: "sloqui:pick",
        line,
        endLine: Number(el.dataset.sloquiEnd ?? line),
        text: snippet(el),
      };
      // sandbox の iframe は origin を持たないので、送り先を絞れない。受け取る側で送り元の iframe を確かめる
      parent.postMessage(message, "*");
    },
    true,
  );

  // 親の画面から届いた、コメント済みの範囲に印を付ける
  const highlight = (ranges: HighlightRange[]) => {
    for (const el of document.querySelectorAll("[data-sloqui-commented]")) {
      el.removeAttribute("data-sloqui-commented");
    }
    for (const range of ranges) {
      const matches = [...document.querySelectorAll<HTMLElement>(`[data-sloqui-line="${range.line}"]`)].filter(
        (el) => Number(el.dataset.sloquiEnd ?? range.line) === range.endLine && snippet(el) === range.text,
      );
      // 外側の要素も同じ文字を持つことがあるので、クリックしたときと同じいちばん内側の要素にだけ付ける
      for (const el of matches.filter((el) => !matches.some((other) => other !== el && el.contains(other)))) {
        el.setAttribute("data-sloqui-commented", "");
      }
    }
  };
  window.addEventListener("message", (e) => {
    if (e.source === parent && e.data?.type === "sloqui:highlight") {
      highlight(e.data.ranges);
    }
  });
}

// iframe の中に差し込んで、クリックしたブロックの行番号を親の画面へ送る
export function withLinePicker(html: string): string {
  const script = `<script>(${picker.toString()})();</script>`;
  const bodyEnd = html.search(/<\/body>(?![\s\S]*<\/body>)/i);
  if (bodyEnd === -1) {
    return html + script;
  }
  return html.slice(0, bodyEnd) + script + html.slice(bodyEnd);
}
