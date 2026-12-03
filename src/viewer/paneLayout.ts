export type PaneLayout = {
  leftWidth: number;
  rightWidth: number;
  leftOpen: boolean;
  rightOpen: boolean;
};

export const DEFAULT_LAYOUT: PaneLayout = { leftWidth: 280, rightWidth: 320, leftOpen: true, rightOpen: true };

// 細すぎると中が読めず、広すぎると真ん中の表示が潰れる
export const MIN_WIDTH = 160;
export const MAX_WIDTH = 640;

export function clampWidth(width: number): number {
  return Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, Math.round(width)));
}

// localStorage に残した値を読む。壊れていたり古い形だったりしたら、使える項目だけを使う
export function parseLayout(saved: string | null): PaneLayout {
  let value: Partial<Record<keyof PaneLayout, unknown>>;
  try {
    value = JSON.parse(saved ?? "{}") ?? {};
  } catch {
    return DEFAULT_LAYOUT;
  }
  const width = (v: unknown, fallback: number) => (typeof v === "number" ? clampWidth(v) : fallback);
  const open = (v: unknown, fallback: boolean) => (typeof v === "boolean" ? v : fallback);
  return {
    leftWidth: width(value.leftWidth, DEFAULT_LAYOUT.leftWidth),
    rightWidth: width(value.rightWidth, DEFAULT_LAYOUT.rightWidth),
    leftOpen: open(value.leftOpen, DEFAULT_LAYOUT.leftOpen),
    rightOpen: open(value.rightOpen, DEFAULT_LAYOUT.rightOpen),
  };
}
