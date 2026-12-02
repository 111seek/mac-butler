import { useEffect, useMemo, useState, type ReactNode } from "react";
import { listen } from "@tauri-apps/api/event";
import {
  Box, Chip, List, ListItemButton, ListItemIcon, ListItemText, Paper, Slider, Stack, Switch, ThemeProvider, Tooltip, Typography, styled,
} from "@mui/material";
import SpeedRounded from "@mui/icons-material/SpeedRounded";
import DashboardCustomizeRounded from "@mui/icons-material/DashboardCustomizeRounded";
import CleaningServicesRounded from "@mui/icons-material/CleaningServicesRounded";
import PowerSettingsNewRounded from "@mui/icons-material/PowerSettingsNewRounded";
import AppsRounded from "@mui/icons-material/AppsRounded";
import OpacityRounded from "@mui/icons-material/OpacityRounded";
import { api, PermissionStatus } from "./api";
import Dashboard from "./pages/Dashboard";
import Collections from "./pages/Collections";
import Cleaner from "./pages/Cleaner";
import Startup from "./pages/Startup";
import Tools from "./pages/Tools";
import { TRANSP_MAX, useAppearance } from "./theme";
import { createGlassTheme } from "./ui/muiTheme";
import { FeedbackProvider } from "./ui/feedback";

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
  const theme = useMemo(() => createGlassTheme(appearance.mode), [appearance.mode]);
  return (
    <ThemeProvider theme={theme}>
      <FeedbackProvider>
        <Shell appearance={appearance} />
      </FeedbackProvider>
    </ThemeProvider>
  );
}

function Shell({ appearance }: { appearance: ReturnType<typeof useAppearance> }) {
  const [page, setPage] = useState<PageKey>("dashboard");
  const [perm, setPerm] = useState<PermissionStatus | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);

  // 集合右键「自动归类规则…」会跳到这里并定位到对应集合
  useEffect(() => {
    const un = listen<string>("focus-collection", (e) => { setPage("desktop"); setFocusId(e.payload); });
    return () => { un.then((f) => f()); };
  }, []);

  useEffect(() => {
    api.checkPermissions().then(setPerm).catch(() => setPerm(null));
  }, [page]);

  return (
    <div className="app">
      <Box
        component="aside"
        className="sidebar"
        sx={{ width: 216, flexShrink: 0, display: "flex", flexDirection: "column", px: 1.25, pb: 1.5 }}
      >
        <div className="drag-region" data-tauri-drag-region />
        <Stack direction="row" spacing={1.25} sx={{ alignItems: "center", px: 1.25, pt: 1, pb: 2.25 }} data-tauri-drag-region>
          <Box
            sx={{
              width: 30, height: 30, borderRadius: "9px", display: "grid", placeItems: "center", color: "#fff", fontWeight: 800,
              background: "linear-gradient(145deg,#7aa0ff,#3b6cff)", boxShadow: "0 6px 16px rgba(59,108,255,.4), inset 0 1px 0 rgba(255,255,255,.5)",
            }}
          >管</Box>
          <Typography sx={{ fontWeight: 750, fontSize: 16 }}>Mac 管家</Typography>
        </Stack>

        <List disablePadding sx={{ display: "grid", gap: 0.5 }}>
          {PAGES.map((p) => {
            const on = page === p.key;
            return (
              <ListItemButton
                key={p.key}
                selected={on}
                onClick={() => setPage(p.key as PageKey)}
                sx={{
                  py: 0.9, px: 1.25,
                  "& .MuiListItemIcon-root": { minWidth: 32, color: on ? "#fff" : "text.secondary" },
                  "&.Mui-selected, &.Mui-selected:hover": {
                    color: "#fff",
                    background: "linear-gradient(180deg, rgba(108,148,255,.95), rgba(58,100,240,.97))",
                    boxShadow: "0 8px 22px rgba(59,108,255,.34), inset 0 1px 0 rgba(255,255,255,.5)",
                  },
                }}
              >
                <ListItemIcon>{p.icon}</ListItemIcon>
                <ListItemText primary={p.label} slotProps={{ primary: { sx: { fontSize: 14, fontWeight: on ? 650 : 500 } } }} />
              </ListItemButton>
            );
          })}
        </List>

        <Box sx={{ flex: 1 }} />
        <Appearance {...appearance} />
        <Box sx={{ px: 1, pt: 1.5, display: "grid", gap: 0.75 }}>
          <Typography variant="caption" color="text.secondary">权限状态</Typography>
          <PermChip ok={perm?.desktop} label="桌面访问" onFix={() => api.openPrivacySettings("files")} />
          <PermChip ok={perm?.full_disk} label="完全磁盘访问" onFix={() => api.openPrivacySettings("full_disk")} />
        </Box>
      </Box>
      <main className="content">
        <div className="drag-region" data-tauri-drag-region />
        <Box sx={{ px: 3.5, pb: 4, pt: 0.5, maxWidth: 1280, width: "100%", mx: "auto" }}>
          {page === "dashboard" && <Dashboard />}
          {page === "desktop" && <Collections focusId={focusId} />}
          {page === "cleaner" && <Cleaner />}
          {page === "startup" && <Startup />}
          {page === "tools" && <Tools />}
        </Box>
      </main>
    </div>
  );
}

/** 白/夜开关：太阳/月亮图标在拇指里 */
const ThemeSwitch = styled(Switch)(() => ({
  width: 54, height: 28,
  "& .MuiSwitch-switchBase": {
    padding: 3,
    "&.Mui-checked": { transform: "translateX(26px)" },
    "& + .MuiSwitch-track": { background: "linear-gradient(180deg,#8fd3ff,#4a9dff)", opacity: 1 },
    "&.Mui-checked + .MuiSwitch-track": { background: "linear-gradient(180deg,#2c3152,#12142a)", opacity: 1 },
  },
  "& .MuiSwitch-thumb": {
    width: 22, height: 22, position: "relative",
    "&::before": {
      content: "''", position: "absolute", inset: 0, display: "grid", placeItems: "center",
      backgroundRepeat: "no-repeat", backgroundPosition: "center", backgroundSize: "14px",
      backgroundImage: `url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.5" fill="%23ffb300"/><g stroke="%23ffb300" stroke-width="2" stroke-linecap="round"><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/></g></svg>')`,
    },
  },
  "& .Mui-checked .MuiSwitch-thumb": {
    background: "#e6e9f5",
    "&::before": {
      backgroundImage: `url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="%235b6390" d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/></svg>')`,
    },
  },
}));

function Appearance({ mode, transparency, toggleMode, setTransparency }: ReturnType<typeof useAppearance>) {
  const dark = mode === "dark";
  return (
    <Paper sx={{ p: 1.5, borderRadius: "16px", boxShadow: "var(--hi)" }}>
      <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between" }}>
        <Box>
          <Typography variant="subtitle2">外观</Typography>
          <Typography variant="caption" color="text.secondary">{dark ? "夜间模式" : "白天模式"}</Typography>
        </Box>
        <Tooltip title={dark ? "切换到白天模式" : "切换到夜间模式"}>
          <ThemeSwitch checked={dark} onChange={toggleMode} slotProps={{ input: { "aria-label": "夜间模式" } }} />
        </Tooltip>
      </Stack>
      <Stack direction="row" spacing={1} sx={{ alignItems: "center", mt: 1.25 }}>
        <OpacityRounded sx={{ fontSize: 16, color: "text.secondary" }} />
        <Typography variant="caption" color="text.secondary" sx={{ flex: 1 }}>玻璃透明度</Typography>
        <Typography variant="caption" sx={{ fontVariantNumeric: "tabular-nums", fontWeight: 600 }}>{transparency}%</Typography>
      </Stack>
      <Slider
        size="small"
        value={transparency}
        min={0}
        max={TRANSP_MAX}
        onChange={(_, v) => setTransparency(v as number)}
        aria-label="玻璃透明度"
        sx={{ mt: 0.25, py: "8px !important" }}
      />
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
