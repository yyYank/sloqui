import "./App.css";
import { Analysis } from "./analysis/Analysis";
import { Viewer } from "./viewer/Viewer";

export function App() {
  // 分析は新しいタブで開く別ページにする
  return location.pathname === "/analysis" ? <Analysis /> : <Viewer />;
}
