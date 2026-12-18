import "./App.css";
import { Analysis } from "./analysis/Analysis";
import { ConfigPage } from "./settings/ConfigPage";
import { Viewer } from "./viewer/Viewer";

export function App() {
  // 分析と設定は、新しいタブで開く別ページにする
  if (location.pathname === "/analysis") {
    return <Analysis />;
  }
  return location.pathname === "/config" ? <ConfigPage /> : <Viewer />;
}
