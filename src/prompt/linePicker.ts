export type PickMessage = {
  type: "sloqui:pick";
  line: number;
  endLine: number;
  text: string;
};

// iframe の中で動くスクリプト。sandbox で親の画面には触れないので、postMessage で行番号だけを送る
function picker() {
  const style = document.createElement("style");
  style.textContent = "[data-sloqui-hover]{outline:2px solid #2563eb !important;outline-offset:2px;cursor:pointer}";
  document.documentElement.appendChild(style);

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
        text: (el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 80),
      };
      // sandbox の iframe は origin を持たないので、送り先を絞れない。受け取る側で送り元の iframe を確かめる
      parent.postMessage(message, "*");
    },
    true,
  );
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
