import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";

export type ThemeMode = "light" | "dark";

const KEY_MODE = "mb.theme";
const KEY_TRANSP = "mb.glassTransparency";
/** 透明度上限：再高文字就压不住壁纸了 */
export const TRANSP_MAX = 90;

export function loadMode(): ThemeMode {
  const v = localStorage.getItem(KEY_MODE);
  return v === "light" ? "light" : "dark";
}

export function loadTransparency(): number {
  const n = Number(localStorage.getItem(KEY_TRANSP));
  return Number.isFinite(n) && localStorage.getItem(KEY_TRANSP) !== null ? clamp(n) : 45;
}

const clamp = (n: number) => Math.min(TRANSP_MAX, Math.max(0, Math.round(n)));

/** 写到 <html> 上：data-theme 切换配色，--o 控制所有玻璃材质的不透明度（1 = 实心） */
export function applyTheme(mode: ThemeMode, transparency: number) {
  const el = document.documentElement;
  el.dataset.theme = mode;
  el.style.setProperty("--o", String(1 - clamp(transparency) / 100));
  el.style.colorScheme = mode;
}

/** 主窗口用：带持久化，并让原生毛玻璃材质（NSVisualEffectView）跟随白/夜 */
export function useAppearance() {
  const [mode, setMode] = useState<ThemeMode>(loadMode);
  const [transparency, setTransparency] = useState<number>(loadTransparency);

  useEffect(() => {
    applyTheme(mode, transparency);
    localStorage.setItem(KEY_MODE, mode);
    localStorage.setItem(KEY_TRANSP, String(transparency));
  }, [mode, transparency]);

  useEffect(() => {
    getCurrentWindow().setTheme(mode).catch(() => {});
  }, [mode]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      invoke("set_main_glass_transparency", { transparency }).catch((e) => console.warn("无法调节原生毛玻璃", e));
    });
    return () => cancelAnimationFrame(frame);
  }, [transparency]);

  return {
    mode,
    transparency,
    setMode,
    setTransparency: (n: number) => setTransparency(clamp(n)),
  };
}
