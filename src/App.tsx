import { useEffect, useMemo, useState, type ReactNode } from "react";
import { listen } from "@tauri-apps/api/event";
import {
  Box, Chip, List, ListItemButton, ListItemIcon, ListItemText, Paper, Slider, Stack, ThemeProvider, ToggleButton, ToggleButtonGroup, Typography,
} from "@mui/material";
import SpeedRounded from "@mui/icons-material/SpeedRounded";
import DashboardCustomizeRounded from "@mui/icons-material/DashboardCustomizeRounded";
import CleaningServicesRounded from "@mui/icons-material/CleaningServicesRounded";
import PowerSettingsNewRounded from "@mui/icons-material/PowerSettingsNewRounded";
import AppsRounded from "@mui/icons-material/AppsRounded";
import DarkModeOutlined from "@mui/icons-material/DarkModeOutlined";
import LightModeOutlined from "@mui/icons-material/LightModeOutlined";
import HealthAndSafetyOutlined from "@mui/icons-material/HealthAndSafetyOutlined";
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
         sx={{ width: 198, flexShrink: 0, display: "flex", flexDirection: "column", px: 1.5, pb: 1.5, overflowY: "auto" }}
      >
        <div className="drag-region" data-tauri-drag-region />
        <Stack direction="row" spacing={1.25} sx={{ alignItems: "center", px: 1.25, pt: 1, pb: 2.25 }} data-tauri-drag-region>
          <Box
            sx={{
              width: 30, height: 30, borderRadius: "9px", display: "grid", placeItems: "center", color: "#fff", fontWeight: 800,
               background: "linear-gradient(145deg,#85abef,#5363bb)", boxShadow: "0 4px 12px #526cc44a, inset 0 1px 0 #fff7",
            }}
           ><HealthAndSafetyOutlined sx={{ fontSize: 19 }} /></Box>
           <Box><Typography sx={{ fontWeight: 750, fontSize: 16 }}>Mac 管家</Typography><Typography color="text.secondary" sx={{ fontSize: 9, letterSpacing: ".13em" }}>SYSTEM UTILITY</Typography></Box>
        </Stack>

         <Typography color="text.secondary" sx={{ px: 1.25, pb: 0.75, fontSize: 11 }}>工作台</Typography>
         <List component="nav" aria-label="工作台" disablePadding sx={{ display: "grid", gap: 0.5 }}>
          {PAGES.map((p) => {
            const on = page === p.key;
            return (
              <ListItemButton
                key={p.key}
                 selected={on}
                 aria-current={on ? "page" : undefined}
                onClick={() => setPage(p.key as PageKey)}
                sx={{
                   position: "relative", border: "1px solid transparent", borderRadius: "9px", py: 0.65, px: 1.25,
                   "& .MuiListItemIcon-root": { minWidth: 28, color: on ? "var(--nav-fg)" : "text.secondary", "& svg": { fontSize: 18 } },
                   "&.Mui-selected, &.Mui-selected:hover": {
                     color: "var(--nav-fg)", background: "var(--nav-fill)", borderColor: "var(--nav-line)",
                     "&::before": { content: '""', position: "absolute", left: -1, width: 2, height: 13, borderRadius: 1, background: "var(--chart-blue)" },
                  },
                }}
              >
                <ListItemIcon>{p.icon}</ListItemIcon>
                <ListItemText primary={p.label} slotProps={{ primary: { sx: { fontSize: 14, fontWeight: on ? 650 : 500 } } }} />
              </ListItemButton>
            );
          })}
        </List>

         <Box sx={{ flex: 1, minHeight: 12 }} />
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
        getAriaValueText={(value) => `${value}%`}
        valueLabelDisplay="auto"
        valueLabelFormat={(value) => `${value}%`}
        sx={{ mt: 0.25, py: "8px !important" }}
      />
      <Stack direction="row" sx={{ justifyContent: "space-between" }}>
        <Typography variant="caption" color="text.secondary">0% 不透明</Typography>
        <Typography variant="caption" color="text.secondary">{TRANSP_MAX}% 更通透</Typography>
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
