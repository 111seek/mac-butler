import React from "react";
import ReactDOM from "react-dom/client";
import { ThemeProvider } from "@mui/material";
import App from "./App";
import CollectionWindow from "./pages/CollectionWindow";
import WidgetWindow from "./pages/WidgetWindow";
import Mini from "./pages/Mini";
import { applyTheme, loadMode } from "./theme";
import { deskTheme } from "./ui/muiTheme";
import "./styles.css";

// 主窗口与桌面窗口共用同一份前端，通过 hash 路由区分：
// #/collection/<id> 集合    #/widget/<id> 小组件    #/mini 菜单栏迷你面板
const cw = location.hash.match(/^#\/collection\/([^?]+)/);
const wg = location.hash.match(/^#\/widget\/([^?]+)/);
const mini = location.hash.startsWith("#/mini");
if (cw || wg) {
  document.documentElement.classList.add("cw");
  // 桌面窗口固定深色：不跟随主窗口的白/夜开关（原生窗口外观也由 Rust 端锁定）
  document.documentElement.dataset.theme = "dark";
  document.documentElement.style.colorScheme = "dark";
} else {
  document.documentElement.classList.add(mini ? "mini" : "glass");
  // 首帧前就套上保存的白/夜，避免闪一下默认配色
  applyTheme(loadMode());
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    {cw || wg ? (
      <ThemeProvider theme={deskTheme}>
        {cw ? <CollectionWindow id={cw[1]} /> : wg && <WidgetWindow id={wg[1]} />}
      </ThemeProvider>
    ) : mini ? <Mini /> : <App />}
  </React.StrictMode>,
);
