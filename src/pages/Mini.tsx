import { useEffect, useRef, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Box, Button, IconButton, LinearProgress, Stack, Typography } from "@mui/material";
import CloseRounded from "@mui/icons-material/CloseRounded";
import OpenInNewRounded from "@mui/icons-material/OpenInNewRounded";
import { api, AppMem, fmtBytes, iconUrl, Overview } from "../api";
import Sparkline, { pushHistory } from "../components/Sparkline";

/** 菜单栏图标点击后弹出的迷你面板。 */
export default function Mini() {
  const [ov, setOv] = useState<Overview | null>(null);
  const [apps, setApps] = useState<AppMem[]>([]);
  const memHist = useRef(new Map<string, number[]>());

  useEffect(() => {
    let alive = true;
    const tick = async () => {
      try {
        const [o, a] = await Promise.all([api.systemOverview(), api.appMemory(4)]);
        if (alive) { setOv(o); setApps(a); pushHistory(memHist.current, a); }
      } catch { /* 忽略单次采集失败 */ }
    };
    tick();
    const t = setInterval(tick, 2000);
    return () => { alive = false; clearInterval(t); };
  }, []);

  const memPct = ov ? (ov.mem_used / ov.mem_total) * 100 : 0;
  const disk = ov?.disks.find((d) => d.mount === "/") ?? ov?.disks[0];
  const diskPct = disk ? ((disk.total - disk.available) / disk.total) * 100 : 0;
  const hide = () => getCurrentWindow().hide();

  return (
    <div className="mini-root">
      <Stack direction="row" spacing={0.75} sx={{ alignItems: "center", px: 1.25, pt: 1, pb: 0.5 }}>
        <Box sx={{ width: 16, height: 16, borderRadius: "5px", display: "grid", placeItems: "center", fontSize: 10, fontWeight: 800, background: "linear-gradient(145deg,#7aa0ff,#3b6cff)" }}>管</Box>
        <Typography sx={{ fontSize: 12, fontWeight: 700, flex: 1 }}>Mac 管家</Typography>
        <Button
          size="small"
          startIcon={<OpenInNewRounded sx={{ fontSize: "13px !important" }} />}
          onClick={() => { api.openMain(); hide(); }}
          sx={{ minHeight: 22, py: 0, px: 1, fontSize: 11, color: "#fff", background: "rgba(255,255,255,.12)", "&:hover": { background: "rgba(255,255,255,.22)" } }}
        >打开</Button>
        <IconButton title="隐藏" onClick={hide} sx={{ width: 22, height: 22, p: 0 }}><CloseRounded sx={{ fontSize: 14 }} /></IconButton>
      </Stack>
      <Box sx={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 1, px: 1.25, pt: 0.5, pb: 1 }}>
        <Cell label="CPU" pct={ov?.cpu_usage ?? 0} text={ov ? `${ov.cpu_usage.toFixed(0)}%` : "–"} />
        <Cell label="内存" pct={memPct} text={ov ? `${memPct.toFixed(0)}%` : "–"} />
        <Cell label="磁盘" pct={diskPct} text={disk ? `${diskPct.toFixed(0)}%` : "–"} />
      </Box>
      <div className="mini-list">
        {apps.map((a) => (
          <div key={a.path} className="mini-app" title={`${a.name} · ${a.pids} 个进程`}>
            <img src={iconUrl(a.path, 24)} width={16} height={16} draggable={false} alt="" />
            <span className="grow ellipsis">{a.name}</span>
            <span className="mini-wave"><Sparkline values={memHist.current.get(a.path) ?? [a.memory]} height={12} color="#6b94ff" strokeWidth={1.4} dot={false} /></span>
            <Typography component="span" sx={{ fontSize: 11, opacity: 0.7, fontVariantNumeric: "tabular-nums", minWidth: 52, textAlign: "right" }}>{fmtBytes(a.memory)}</Typography>
          </div>
        ))}
        {!apps.length && <Typography sx={{ fontSize: 11, opacity: 0.6 }}>正在采集…</Typography>}
      </div>
    </div>
  );
}

function Cell({ label, pct, text }: { label: string; pct: number; text: string }) {
  const tone = pct > 90 ? "#ef4444" : pct > 75 ? "#f59e0b" : "#10b981";
  return (
    <Box>
      <Stack direction="row" sx={{ alignItems: "baseline", justifyContent: "space-between" }}>
        <Typography sx={{ fontSize: 11, opacity: 0.65 }}>{label}</Typography>
        <Typography sx={{ fontSize: 12, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{text}</Typography>
      </Stack>
      <LinearProgress variant="determinate" value={Math.min(pct, 100)}
        sx={{ mt: 0.4, "& .MuiLinearProgress-bar": { bgcolor: tone, boxShadow: `0 0 6px ${tone}` } }} />
    </Box>
  );
}
