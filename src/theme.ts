import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";

export type ThemeMode = "light" | "dark";

const KEY_MODE = "mb.theme";
const KEY_TRANSP = "mb.glassTransparency";
const KEY_MINI_TRANSP = "mb.miniTransparency";
/** 滑块刻度；满档由原生窗口映射为 50% 的实际透明度。 */
export const TRANSP_MAX = 100;

export function loadMode(): ThemeMode {
  const v = localStorage.getItem(KEY_MODE);
  return v === "light" ? "light" : "dark";
}

export function loadTransparency(): number {
  return readTransparency(KEY_TRANSP);
}

export function loadMiniTransparency(): number {
  return readTransparency(KEY_MINI_TRANSP);
}

function readTransparency(key: string): number {
  const saved = localStorage.getItem(key);
  const n = Number(saved);
  return saved !== null && Number.isFinite(n) ? clamp(n) : 45;
}

const clamp = (n: number) => Math.min(TRANSP_MAX, Math.max(0, Math.round(n)));

export function applyTheme(mode: ThemeMode) {
  const el = document.documentElement;
  el.dataset.theme = mode;
  el.style.colorScheme = mode;
}

function useWindowTransparency(key: string, transparency: number) {
  useEffect(() => {
    localStorage.setItem(key, String(transparency));
    const frame = requestAnimationFrame(() => {
      invoke("set_window_transparency", { transparency }).catch((e) => console.warn("无法调节窗口透明度", e));
    });
    return () => cancelAnimationFrame(frame);
  }, [key, transparency]);
}

/** 主窗口用：带持久化，并让原生毛玻璃材质（NSVisualEffectView）跟随白/夜 */
export function useAppearance() {
  const [mode, setMode] = useState<ThemeMode>(loadMode);
  const [transparency, setTransparency] = useState<number>(loadTransparency);
  useWindowTransparency(KEY_TRANSP, transparency);

  useEffect(() => {
    applyTheme(mode);
    localStorage.setItem(KEY_MODE, mode);
    getCurrentWindow().setTheme(mode).catch(() => {});
  }, [mode]);

  return {
    mode,
    transparency,
    setMode,
    setTransparency: (n: number) => setTransparency(clamp(n)),
  };
}

/** 监控只跟随主窗口的主题，透明度单独保存。 */
export function useMiniAppearance() {
  const [mode, setMode] = useState(loadMode);
  const [transparency, setTransparency] = useState(loadMiniTransparency);
  useWindowTransparency(KEY_MINI_TRANSP, transparency);

  useEffect(() => {
    const syncMode = () => setMode(loadMode());
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY_MODE || e.key === null) syncMode();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", syncMode);
    syncMode();
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", syncMode);
    };
  }, []);

  useEffect(() => applyTheme(mode), [mode]);

  return { mode, transparency, setTransparency: (n: number) => setTransparency(clamp(n)) };
}
