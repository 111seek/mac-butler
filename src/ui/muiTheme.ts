import { alpha, createTheme, type Theme } from "@mui/material/styles";
import type { ThemeMode } from "../theme";

/**
 * 玻璃风格 MUI 主题。
 * 颜色以外的「玻璃材质」全部引用 styles.css 里的 CSS 变量（--panel / --glass-line / --hi / --shadow / --blur / --o），
 * 窗口透明度在原生窗口层处理，不需要重建主题。
 */
export const PRIMARY = "#3b6cff";

const FONT = '-apple-system, BlinkMacSystemFont, "PingFang SC", "Helvetica Neue", sans-serif';

export function createGlassTheme(mode: ThemeMode, warm = false): Theme {
  const dark = mode === "dark";
  const accent = warm ? (dark ? "#FF7A2F" : "#a94714") : PRIMARY;
  const text = warm ? (dark ? "#F5EFE6" : "#2c231b") : (dark ? "#f1f4fe" : "#202942");
  const muted = warm ? (dark ? "#b6aba0" : "#6d5b4d") : (dark ? "#a5afc5" : "#505e79");

  return createTheme({
    palette: {
      mode,
      primary: { main: accent, light: warm ? "#FF7A2F" : "#6b94ff", dark: warm ? "#a94714" : "#2a52d6", contrastText: warm && dark ? "#20150f" : "#fff" },
      success: { main: "#34c759" },
      warning: { main: "#ff9f0a" },
      error: { main: "#ff3b30" },
      info: { main: "#0a84ff" },
      text: { primary: text, secondary: muted },
      divider: dark ? "rgba(255,255,255,0.10)" : "rgba(20,30,60,0.10)",
      background: { default: "transparent", paper: dark ? "#161b28" : "#fdfdff" },
      action: {
        hover: dark ? "rgba(255,255,255,0.07)" : "rgba(20,30,60,0.05)",
        selected: alpha(accent, dark ? 0.24 : 0.12),
      },
    },
    shape: { borderRadius: 12 },
    typography: {
      fontFamily: FONT,
      htmlFontSize: 14,
      fontSize: 14,
      h1: { fontSize: 24, fontWeight: warm ? 500 : 700, letterSpacing: -0.3 },
      h2: { fontSize: warm ? 15 : 17, fontWeight: warm ? 500 : 650 },
      h3: { fontSize: 15, fontWeight: 600 },
      subtitle1: { fontSize: 14, fontWeight: 600 },
      subtitle2: { fontSize: 13, fontWeight: 600 },
      body1: { fontSize: 14 },
      body2: { fontSize: 13 },
      caption: { fontSize: 12 },
      button: { textTransform: "none", fontWeight: 600 },
    },
    components: {
      MuiButtonBase: { defaultProps: { disableRipple: true } },
      MuiPaper: {
        defaultProps: { elevation: 0 },
        styleOverrides: {
          root: {
            backgroundImage: "none",
            background: "var(--panel)",
            backdropFilter: "var(--blur)",
            WebkitBackdropFilter: "var(--blur)",
            border: "1px solid var(--glass-line)",
            boxShadow: "var(--shadow), var(--hi)",
            transition: "background-color .3s ease, border-color .3s ease",
          },
          rounded: { borderRadius: warm ? 24 : 20 },
        },
      },
      MuiCard: { defaultProps: { elevation: 0 } },
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: {
          root: { borderRadius: 999, paddingInline: 16, minHeight: 32, whiteSpace: "nowrap" },
          sizeSmall: { minHeight: 28, paddingInline: 12, fontSize: 12.5 },
          sizeLarge: { minHeight: 44, paddingInline: 28, fontSize: 15 },
          contained: ({ ownerState }) =>
            ownerState.color === "error"
              ? {
                  background: "linear-gradient(180deg, #ff6b62, #ff3b30)",
                  boxShadow: `0 8px 20px ${alpha("#ff3b30", 0.3)}, inset 0 1px 0 rgba(255,255,255,.4)`,
                  "&:hover": { boxShadow: `0 10px 26px ${alpha("#ff3b30", 0.4)}, inset 0 1px 0 rgba(255,255,255,.4)` },
                }
              : warm ? { background: accent, boxShadow: "none" } : {
                  background: `linear-gradient(180deg, ${alpha("#6b94ff", 0.98)}, ${alpha("#3d66f2", 0.98)})`,
                  boxShadow: `0 8px 20px ${alpha(PRIMARY, 0.35)}, inset 0 1px 0 rgba(255,255,255,.45)`,
                  "&:hover": { boxShadow: `0 10px 26px ${alpha(PRIMARY, 0.45)}, inset 0 1px 0 rgba(255,255,255,.45)` },
                },
          outlined: {
            background: "var(--panel-strong)",
            borderColor: "var(--glass-line)",
            backdropFilter: warm ? "var(--blur)" : "blur(20px) saturate(180%)",
            boxShadow: "0 2px 8px rgba(0,0,0,.06), var(--hi)",
            "&:hover": { borderColor: alpha(accent, 0.5), background: "var(--panel-strong)" },
          },
          colorInherit: { color: text },
          text: { "&:hover": { background: "var(--hover)" } },
          disabled: { "&.MuiButton-contained": { background: "var(--track)", boxShadow: "none" } },
        },
      },
      MuiIconButton: {
        styleOverrides: {
          root: { borderRadius: 10, "&:hover": { background: "var(--hover)" } },
        },
      },
      MuiToggleButtonGroup: {
        styleOverrides: {
          root: {
            padding: 3, gap: 2, borderRadius: 999,
            background: "var(--hover)", border: "1px solid var(--glass-line)",
          },
          grouped: { border: 0, borderRadius: "999px !important", margin: 0 },
        },
      },
      MuiToggleButton: {
        styleOverrides: {
          root: {
            textTransform: "none", fontWeight: 600, fontSize: 12.5, lineHeight: 1.2,
            padding: "5px 14px", color: muted, border: 0,
            "&.Mui-selected, &.Mui-selected:hover": {
              color: text, background: "var(--panel-strong)",
              boxShadow: "var(--hi), 0 1px 4px rgba(0,0,0,.14)",
            },
          },
        },
      },
      MuiTabs: {
        styleOverrides: {
          root: {
            minHeight: 0, padding: 3, borderRadius: 999,
            background: "var(--hover)", border: "1px solid var(--glass-line)", width: "fit-content",
          },
          indicator: {
            height: "100%", borderRadius: 999, zIndex: 0,
            background: "var(--panel-strong)", boxShadow: "var(--hi), 0 1px 4px rgba(0,0,0,.14)",
          },
          list: { gap: 2 },
        },
      },
      MuiTab: {
        styleOverrides: {
          root: {
            zIndex: 1, minHeight: 0, minWidth: 0, padding: "6px 16px", borderRadius: 999,
            fontSize: 13, fontWeight: 600, color: muted, textTransform: "none",
            "&.Mui-selected": { color: text },
          },
        },
      },
      MuiSwitch: {
        styleOverrides: {
          root: { width: 46, height: 28, padding: 0, overflow: "visible" },
          switchBase: {
            padding: 3,
            "&.Mui-checked": { transform: "translateX(18px)", color: "#fff" },
            "&.Mui-checked + .MuiSwitch-track": { opacity: 1, background: warm ? accent : "#34c759" },
            "&.Mui-disabled + .MuiSwitch-track": { opacity: 0.35 },
          },
          thumb: { width: 22, height: 22, background: "#fff", boxShadow: "0 2px 6px rgba(0,0,0,.28)" },
          track: {
            borderRadius: 14, opacity: 1,
            background: dark ? "rgba(255,255,255,0.18)" : "rgba(20,30,60,0.16)",
            transition: "background-color .25s ease",
          },
        },
      },
      MuiSlider: {
        styleOverrides: {
          root: { height: 6, padding: "10px 0" },
          rail: { opacity: 1, background: "var(--track)" },
          track: { border: 0 },
          thumb: {
            width: 18, height: 18, background: "#fff",
            border: "0.5px solid rgba(0,0,0,.12)", boxShadow: "0 2px 6px rgba(0,0,0,.28)",
            "&:hover, &.Mui-focusVisible, &.Mui-active": { boxShadow: `0 0 0 6px ${alpha(accent, 0.18)}` },
            "&::before": { display: "none" },
          },
        },
      },
      MuiCheckbox: {
        defaultProps: { size: "small" },
        styleOverrides: { root: { padding: 6, color: muted } },
      },
      MuiChip: {
        styleOverrides: {
          root: { fontWeight: 600, borderRadius: 999 },
          sizeSmall: { height: 22, fontSize: 11.5 },
          outlined: { borderColor: "var(--glass-line)", background: "var(--field)" },
        },
      },
      MuiLinearProgress: {
        styleOverrides: {
          root: { height: 6, borderRadius: 3, background: "var(--track)" },
          bar: { borderRadius: 3 },
        },
      },
      MuiTooltip: {
        defaultProps: { arrow: true, enterDelay: 400 },
        styleOverrides: {
          tooltip: {
            fontSize: 12, borderRadius: 8, padding: "6px 10px",
            background: dark ? "rgba(40,42,54,.92)" : "rgba(30,32,40,.88)",
            backdropFilter: "blur(16px)",
          },
          arrow: { color: dark ? "rgba(40,42,54,.92)" : "rgba(30,32,40,.88)" },
        },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            borderRadius: 999, background: "var(--field)",
            backdropFilter: warm ? "var(--blur)" : "blur(20px) saturate(170%)",
            "& .MuiOutlinedInput-notchedOutline": { borderColor: "var(--glass-line)" },
            "&:hover .MuiOutlinedInput-notchedOutline": { borderColor: alpha(accent, 0.45) },
            "&.MuiInputBase-adornedStart": { paddingLeft: 12 },
            "&.MuiInputBase-adornedStart .MuiOutlinedInput-input": { paddingLeft: 0 },
          },
          input: { padding: "7px 14px" },
          sizeSmall: { "& .MuiOutlinedInput-input": { padding: "5px 12px", fontSize: 13 } },
          multiline: { borderRadius: 14 },
        },
      },
      MuiSelect: { styleOverrides: { select: { paddingRight: "32px !important" } } },
      MuiMenu: {
        styleOverrides: {
          paper: { borderRadius: 14, marginTop: 4, background: dark ? "rgba(40,42,54,.88)" : "rgba(255,255,255,.88)" },
          list: { padding: 4 },
        },
      },
      MuiMenuItem: { styleOverrides: { root: { borderRadius: 8, fontSize: 13, minHeight: 32 } } },
      MuiDialog: {
        styleOverrides: {
          paper: {
            borderRadius: 24, padding: 4,
            background: dark ? "rgba(36,38,48,.82)" : "rgba(255,255,255,.80)",
            backdropFilter: warm ? "var(--blur)" : "blur(40px) saturate(190%)",
          },
        },
      },
      MuiBackdrop: {
        styleOverrides: {
          root: { "&:not(.MuiBackdrop-invisible)": { background: "rgba(0,0,0,.28)", backdropFilter: "blur(2px)" } },
        },
      },
      MuiDialogTitle: { styleOverrides: { root: { fontSize: 17, fontWeight: 700, paddingBottom: 6 } } },
      MuiDialogActions: { styleOverrides: { root: { padding: "8px 20px 18px", gap: 6 } } },
      MuiAlert: {
        styleOverrides: {
          root: {
            borderRadius: 14, alignItems: "center",
            backdropFilter: "var(--blur)", border: "1px solid var(--glass-line)",
          },
          colorInfo: { "&.MuiAlert-standard": { background: alpha(PRIMARY, dark ? 0.18 : 0.1) } },
          colorWarning: { "&.MuiAlert-standard": { background: alpha("#ff9f0a", dark ? 0.18 : 0.12) } },
        },
      },
      MuiSnackbarContent: {
        styleOverrides: {
          root: {
            borderRadius: 14, color: text, fontSize: 13,
            background: dark ? "rgba(44,46,58,.88)" : "rgba(255,255,255,.88)",
            backdropFilter: warm ? "var(--blur)" : "blur(30px) saturate(190%)",
            border: "1px solid var(--glass-line)", boxShadow: "var(--shadow), var(--hi)",
          },
        },
      },
      MuiTableCell: {
        styleOverrides: {
          root: { borderBottom: "1px solid var(--line)", padding: "9px 14px", fontSize: 13 },
          head: { color: muted, fontSize: 12, fontWeight: 600, background: "var(--hover)" },
        },
      },
      MuiTableRow: {
        styleOverrides: { root: { "&:last-child td": { borderBottom: 0 }, "&.MuiTableRow-hover:hover": { background: "var(--hover)" } } },
      },
      MuiListItemButton: {
        styleOverrides: {
          root: {
            borderRadius: 12,
            "&:hover": { background: "var(--hover)" },
          },
        },
      },
      MuiSkeleton: { styleOverrides: { root: { background: "var(--track)" } } },
    },
  });
}

/** 桌面窗口（集合 / 小组件 / 菜单栏面板）：始终浮在壁纸上，固定白字暗玻璃 */
export const deskTheme = (() => {
  const t = createGlassTheme("dark");
  return createTheme(t, {
    palette: { background: { paper: "transparent" } },
    components: {
      MuiPaper: { styleOverrides: { root: { background: "rgba(32,32,40,.86)", border: "1px solid rgba(255,255,255,.16)", boxShadow: "0 18px 50px rgba(0,0,0,.5)" } } },
      MuiIconButton: { styleOverrides: { root: { color: "#fff", borderRadius: 6, "&:hover": { background: "rgba(255,255,255,.14)" } } } },
      MuiLinearProgress: { styleOverrides: { root: { height: 4, background: "rgba(255,255,255,.16)" } } },
      MuiTooltip: { defaultProps: { enterDelay: 600 } },
    },
  });
})();
