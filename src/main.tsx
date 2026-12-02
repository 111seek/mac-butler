import React from "react";
import ReactDOM from "react-dom/client";
import { ThemeProvider } from "@mui/material";
import App from "./App";
import CollectionWindow from "./pages/CollectionWindow";
import WidgetWindow from "./pages/WidgetWindow";
import Mini from "./pages/Mini";
import { applyTheme, loadMode, loadTransparency } from "./theme";
import { deskTheme } from "./ui/muiTheme";
import "./styles.css";

// 主窗口与桌面窗口共用同一份前端，通过 hash 路由区分：
// #/collection/<id> 集合    #/widget/<id> 小组件    #/mini 菜单栏迷你面板
const cw = location.hash.match(/^#\/collection\/([^?]+)/);
const wg = location.hash.match(/^#\/widget\/([^?]+)/);
const mini = location.hash.startsWith("#/mini");
if (cw || wg) document.documentElement.classList.add("cw");
else if (mini) document.documentElement.classList.add("mini");
if (cw || wg || mini) {
  // 桌面窗口固定深色：不跟随主窗口的白/夜开关（原生窗口外观也由 Rust 端锁定）
  document.documentElement.dataset.theme = "dark";
  document.documentElement.style.colorScheme = "dark";
} else {
  document.documentElement.classList.add("glass");
  // 首帧前就套上保存的白/夜与透明度，避免闪一下默认配色
  applyTheme(loadMode(), loadTransparency());
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    {cw || wg || mini ? (
      <ThemeProvider theme={deskTheme}>
        {cw ? <CollectionWindow id={cw[1]} /> : wg ? <WidgetWindow id={wg[1]} /> : <Mini />}
      </ThemeProvider>
    ) : (
      <App />
    )}
  </React.StrictMode>,
);
