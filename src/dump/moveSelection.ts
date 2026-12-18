// 上下のキーで、一覧の次に選ぶ位置を返す。端では止まる。動かさないときは null
export function moveSelection(current: number, length: number, key: string): number | null {
  if (length === 0 || (key !== "ArrowDown" && key !== "ArrowUp")) {
    return null;
  }
  if (current < 0) {
    return key === "ArrowDown" ? 0 : length - 1;
  }
  return key === "ArrowDown" ? Math.min(current + 1, length - 1) : Math.max(current - 1, 0);
}
