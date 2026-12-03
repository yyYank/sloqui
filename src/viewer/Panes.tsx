import { PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen } from "lucide-react";
import { type PointerEvent, type ReactNode, useEffect, useState } from "react";
import { clampWidth, type PaneLayout, parseLayout } from "./paneLayout";

const STORAGE_KEY = "sloqui:pane-layout";

// 幅や開閉は見る人ごとの好みなので、ブラウザに覚えさせる。使えない環境でも画面は動くようにする
function loadLayout(): PaneLayout {
  try {
    return parseLayout(localStorage.getItem(STORAGE_KEY));
  } catch {
    return parseLayout(null);
  }
}

function saveLayout(layout: PaneLayout) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(layout));
  } catch {
    // 覚えられなくても、今の画面ではそのまま使える
  }
}

type Props = {
  left: ReactNode;
  center: ReactNode;
  right: ReactNode;
};

// 左（ファイル一覧）・真ん中（表示）・右（コメント）の 3 つの枠。左右は幅を変えられ、畳める
export function Panes({ left, center, right }: Props) {
  const [layout, setLayout] = useState(loadLayout);

  useEffect(() => saveLayout(layout), [layout]);

  function startResize(side: "left" | "right", e: PointerEvent) {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = side === "left" ? layout.leftWidth : layout.rightWidth;
    // ドラッグ中にポインターが iframe の上に入ると、動きを拾えなくなるので止める
    document.body.classList.add("resizing");
    const move = (ev: globalThis.PointerEvent) => {
      const dx = ev.clientX - startX;
      const width = clampWidth(side === "left" ? startWidth + dx : startWidth - dx);
      setLayout((l) => (side === "left" ? { ...l, leftWidth: width } : { ...l, rightWidth: width }));
    };
    const stop = () => {
      document.body.classList.remove("resizing");
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop);
  }

  const setOpen = (side: "left" | "right", open: boolean) =>
    setLayout((l) => (side === "left" ? { ...l, leftOpen: open } : { ...l, rightOpen: open }));

  const columns = [
    layout.leftOpen ? `${layout.leftWidth}px` : "auto",
    "minmax(0, 1fr)",
    layout.rightOpen ? `${layout.rightWidth}px` : "auto",
  ].join(" ");

  return (
    <div className="viewer" style={{ gridTemplateColumns: columns }}>
      {layout.leftOpen ? (
        <div className="pane pane-left">
          <div className="pane-header">
            <span className="brand">
              <img src="/favicon.png" alt="" width={16} height={16} />
              sloqui
            </span>
            <button type="button" onClick={() => setOpen("left", false)} title="ファイル一覧を畳む">
              <PanelLeftClose size={16} />
            </button>
          </div>
          <div className="pane-body">{left}</div>
          <div className="pane-resizer" onPointerDown={(e) => startResize("left", e)} />
        </div>
      ) : (
        <button
          type="button"
          className="pane-collapsed"
          onClick={() => setOpen("left", true)}
          title="ファイル一覧を開く"
        >
          <PanelLeftOpen size={16} />
        </button>
      )}
      <div className="pane pane-center">{center}</div>
      {layout.rightOpen ? (
        <div className="pane pane-right">
          <div className="pane-resizer" onPointerDown={(e) => startResize("right", e)} />
          <div className="pane-header">
            <button type="button" onClick={() => setOpen("right", false)} title="コメント欄を畳む">
              <PanelRightClose size={16} />
            </button>
            <span>コメント</span>
          </div>
          <div className="pane-body">{right}</div>
        </div>
      ) : (
        <button
          type="button"
          className="pane-collapsed"
          onClick={() => setOpen("right", true)}
          title="コメント欄を開く"
        >
          <PanelRightOpen size={16} />
        </button>
      )}
    </div>
  );
}
