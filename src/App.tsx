import { useEffect, useMemo, useState, type ReactNode } from "react";
import { listen } from "@tauri-apps/api/event";
import {
  Box, Chip, IconButton, Paper, Popover, Slider, Stack, ThemeProvider, ToggleButton, ToggleButtonGroup, Tooltip, Typography,
} from "@mui/material";
import SpeedRounded from "@mui/icons-material/SpeedRounded";
import DashboardCustomizeRounded from "@mui/icons-material/DashboardCustomizeRounded";
import CleaningServicesRounded from "@mui/icons-material/CleaningServicesRounded";
import PowerSettingsNewRounded from "@mui/icons-material/PowerSettingsNewRounded";
import AppsRounded from "@mui/icons-material/AppsRounded";
import DarkModeOutlined from "@mui/icons-material/DarkModeOutlined";
import LightModeOutlined from "@mui/icons-material/LightModeOutlined";
import HealthAndSafetyOutlined from "@mui/icons-material/HealthAndSafetyOutlined";
import TuneRounded from "@mui/icons-material/TuneRounded";
import { api, PermissionStatus } from "./api";
import Dashboard from "./pages/Dashboard";
import Collections from "./pages/Collections";
import Cleaner from "./pages/Cleaner";
import Startup from "./pages/Startup";
import Tools from "./pages/Tools";
import { TRANSP_MAX, useAppearance } from "./theme";
import { createGlassTheme } from "./ui/muiTheme";
import { FeedbackProvider } from "./ui/feedback";
import { SystemLoadProvider } from "./ui/SystemLoad";

const PAGES: { key: string; label: string; icon: ReactNode }[] = [
  { key: "dashboard", label: "系统概览", icon: <SpeedRounded /> },
  { key: "desktop", label: "桌面集合", icon: <DashboardCustomizeRounded /> },
  { key: "cleaner", label: "垃圾清理", icon: <CleaningServicesRounded /> },
  { key: "startup", label: "启动项", icon: <PowerSettingsNewRounded /> },
  { key: "tools", label: "卸载与查重", icon: <AppsRounded /> },
];
type PageKey = "dashboard" | "desktop" | "cleaner" | "startup" | "tools";

export default function App() {
  const appearance = useAppearance();
  const theme = useMemo(() => createGlassTheme(appearance.mode, true), [appearance.mode]);
  return (
    <ThemeProvider theme={theme}>
      <FeedbackProvider>
        <SystemLoadProvider><Shell appearance={appearance} /></SystemLoadProvider>
      </FeedbackProvider>
    </ThemeProvider>
  );
}

function Shell({ appearance }: { appearance: ReturnType<typeof useAppearance> }) {
  const [page, setPage] = useState<PageKey>("dashboard");
  const [perm, setPerm] = useState<PermissionStatus | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [settings, setSettings] = useState<HTMLElement | null>(null);
  const [cleanTab, setCleanTab] = useState<"junk" | "large">("junk");
  const [trendPeriod, setTrendPeriod] = useState<5 | 15>(15);

  // 集合右键「自动归类规则…」会跳到这里并定位到对应集合
  useEffect(() => {
    const un = listen<string>("focus-collection", (e) => { setPage("desktop"); setFocusId(e.payload); });
    return () => { un.then((f) => f()); };
  }, []);

  useEffect(() => {
    api.checkPermissions().then(setPerm).catch(() => setPerm(null));
  }, [page]);

  return (
    <div className="app warm-shell">
      <header className="warm-titlebar" data-tauri-drag-region>
        <HealthAndSafetyOutlined sx={{ fontSize: 17, pointerEvents: "none" }} />
        <Typography component="span" sx={{ pointerEvents: "none", fontWeight: 500 }}>Mac 管家</Typography>
        <Typography component="span" color="text.secondary" sx={{ pointerEvents: "none", fontSize: 11 }}> / 桌面系统工具</Typography>
      </header>
      <div className="warm-workspace">
        <nav className="warm-rail" aria-label="工作台">
          {PAGES.map((p) => {
            const on = page === p.key;
            return (
              <Tooltip key={p.key} title={p.label} placement="right">
                <IconButton aria-label={p.label} aria-current={on ? "page" : undefined} onClick={() => { setCleanTab("junk"); setPage(p.key as PageKey); }}>{p.icon}</IconButton>
              </Tooltip>
            );
          })}
          <hr />
          <Tooltip title={`外观设置 · 透明度 ${appearance.transparency}%`} placement="right">
            <IconButton aria-label="外观设置" aria-haspopup="dialog" aria-expanded={!!settings} onClick={(e) => setSettings(e.currentTarget)}><TuneRounded /></IconButton>
          </Tooltip>
        </nav>
        <Popover open={!!settings} anchorEl={settings} onClose={() => setSettings(null)}
          anchorOrigin={{ vertical: "bottom", horizontal: "right" }} transformOrigin={{ vertical: "bottom", horizontal: "left" }}
          slotProps={{ paper: { role: "dialog", "aria-label": "外观与权限", sx: { ml: 1.6, width: 238, p: 1.25, background: "var(--settings-bg)" } } }}>
          <Appearance {...appearance} />
          <Box sx={{ px: 1, pt: 1.5, display: "grid", gap: 0.75 }}>
          <Typography variant="caption" color="text.secondary">权限状态</Typography>
          <PermChip ok={perm?.desktop} label="桌面访问" onFix={() => api.openPrivacySettings("files")} />
          <PermChip ok={perm?.full_disk} label="完全磁盘访问" onFix={() => api.openPrivacySettings("full_disk")} />
          </Box>
        </Popover>
      <main className="content">
        <Box sx={{ px: 2.25, pb: 3, pt: 2.25, maxWidth: 1450, width: "100%", mx: "auto" }}>
          {page === "dashboard" && <Dashboard period={trendPeriod} onPeriodChange={setTrendPeriod} onNavigate={(target) => {
            setCleanTab(target === "large" ? "large" : "junk");
            setPage(target === "large" || target === "cleaner" ? "cleaner" : target);
          }} />}
          {page === "desktop" && <Collections focusId={focusId} />}
          {page === "cleaner" && <Cleaner key={cleanTab} initialTab={cleanTab} />}
          {page === "startup" && <Startup />}
          {page === "tools" && <Tools />}
        </Box>
      </main>
      </div>
    </div>
  );
}

function Appearance({ mode, transparency, setMode, setTransparency }: ReturnType<typeof useAppearance>) {
  return (
    <Paper sx={{ p: 1.25, borderRadius: "12px", boxShadow: "var(--hi)" }}>
      <Typography variant="subtitle2" sx={{ mb: 0.75 }}>外观设置</Typography>
      <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between" }}>
        <Typography variant="caption" color="text.secondary">界面主题</Typography>
        <ToggleButtonGroup exclusive size="small" value={mode} aria-label="界面主题"
          onChange={(_, next) => { if (next === "light" || next === "dark") setMode(next); }}
          sx={{ borderRadius: "8px", "& .MuiToggleButton-root": { px: 0.5, py: 0.45, gap: 0.25, fontSize: 10 }, "& svg": { fontSize: 12 } }}>
          <ToggleButton value="light"><LightModeOutlined />浅色</ToggleButton>
          <ToggleButton value="dark"><DarkModeOutlined />深色</ToggleButton>
        </ToggleButtonGroup>
      </Stack>
      <Stack direction="row" spacing={1} sx={{ alignItems: "center", mt: 1.25 }}>
        <Typography variant="caption" color="text.secondary" sx={{ flex: 1 }}>窗口透明度</Typography>
        <Typography variant="caption" sx={{ fontVariantNumeric: "tabular-nums", fontWeight: 600 }}>{transparency}%</Typography>
      </Stack>
      <Slider
        size="small"
        value={transparency}
        min={0}
        max={TRANSP_MAX}
        onChange={(_, v) => setTransparency(v as number)}
        aria-label="窗口透明度"
        getAriaValueText={(value) => `${value}%`}
        valueLabelDisplay="auto"
        valueLabelFormat={(value) => `${value}%`}
        sx={{ mt: 0.25, py: "8px !important" }}
      />
      <Stack direction="row" sx={{ justifyContent: "space-between" }}>
        <Typography variant="caption" color="text.secondary">0% 最浓</Typography>
        <Typography variant="caption" color="text.secondary">{TRANSP_MAX}% 半透</Typography>
      </Stack>
    </Paper>
  );
}

function PermChip({ ok, label, onFix }: { ok?: boolean; label: string; onFix: () => void }) {
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: "center", fontSize: 12.5 }}>
      <Box sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: ok ? "success.main" : "warning.main", boxShadow: (t) => `0 0 6px ${ok ? t.palette.success.main : t.palette.warning.main}` }} />
      <Typography variant="caption" sx={{ flex: 1, color: "text.primary" }}>{label}</Typography>
      {!ok && <Chip label="去授权" size="small" color="primary" variant="outlined" onClick={onFix} sx={{ height: 20, fontSize: 11 }} />}
    </Stack>
  );
}
