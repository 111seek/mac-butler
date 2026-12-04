import { useEffect, useMemo, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Button, IconButton, Slider, Stack, ThemeProvider, ToggleButton, ToggleButtonGroup, Typography } from "@mui/material";
import CloseRounded from "@mui/icons-material/CloseRounded";
import MemoryOutlined from "@mui/icons-material/MemoryOutlined";
import StorageOutlined from "@mui/icons-material/StorageOutlined";
import SpeedOutlined from "@mui/icons-material/SpeedOutlined";
import TuneRounded from "@mui/icons-material/TuneRounded";
import { api, fmtBytes, iconUrl, type AppMem, type Overview, type ProcInfo } from "../api";
import { TrendChart } from "../components/Sparkline";
import { TRANSP_MAX, useMiniAppearance } from "../theme";
import { createGlassTheme } from "../ui/muiTheme";

type Metric = "cpu" | "mem" | "disk";
type Sample = { at: number; cpu: number; mem: number; disk?: number };
const modes = [["cpu", "CPU"], ["mem", "内存"], ["disk", "磁盘"]] as const;
const percent = (used: number, total: number) => total > 0 ? Math.round(Math.max(0, Math.min(100, used / total * 100))) : 0;
const startupDisk = (overview: Overview) => overview.disks.find((disk) => disk.mount === "/") ?? overview.disks[0];

export default function Mini() {
  const appearance = useMiniAppearance();
  const theme = useMemo(() => createGlassTheme(appearance.mode, true), [appearance.mode]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mode, setMode] = useState<Metric>("mem");
  const [range, setRange] = useState<60 | 900>(60);
  const [data, setData] = useState<{ overview: Overview; samples: Sample[] } | null>(null);
  const [apps, setApps] = useState<AppMem[]>([]);
  const [processes, setProcesses] = useState<ProcInfo[]>([]);
  const [failed, setFailed] = useState(false);
  const [rankFailed, setRankFailed] = useState(false);

  useEffect(() => {
    let alive = true, pending = false;
    async function tick() {
      if (pending) return;
      pending = true;
      try {
        const overview = await api.systemOverview();
        if (!alive) return;
        const disk = startupDisk(overview), at = Date.now();
        const sample = { at, cpu: overview.cpu_usage, mem: percent(overview.mem_used, overview.mem_total), disk: disk && percent(disk.total - disk.available, disk.total) };
        setData((old) => ({ overview, samples: [...(old?.samples ?? []).filter((s) => s.at >= at - 900_000), sample].slice(-451) }));
        setFailed(false);
      } catch { if (alive) setFailed(true); }
      finally { pending = false; }
    }
    void tick();
    const timer = setInterval(tick, 2000);
    return () => { alive = false; clearInterval(timer); };
  }, []);

  useEffect(() => {
    if (mode === "disk") return;
    let alive = true, pending = false;
    async function tick() {
      if (pending) return;
      pending = true;
      try {
        if (mode === "mem") { const rows = await api.appMemory(4); if (alive) setApps(rows); }
        else { const rows = await api.topProcesses("cpu", 4); if (alive) setProcesses(rows); }
        if (alive) setRankFailed(false);
      } catch { if (alive) setRankFailed(true); }
      finally { pending = false; }
    }
    void tick();
    const timer = setInterval(tick, 4000);
    return () => { alive = false; clearInterval(timer); };
  }, [mode]);

  const ov = data?.overview;
  const disk = ov && startupDisk(ov);
  const usedDisk = disk ? Math.max(0, disk.total - disk.available) : 0;
  const latest = data?.samples.at(-1);
  const value = latest?.[mode];
  const high = value !== undefined && value >= 80;
  const tone = high ? "var(--load-high)" : "var(--chart-blue)";
  const label = mode === "cpu" ? "CPU 占用" : mode === "mem" ? "内存占用" : "磁盘已用";
  const description = mode === "cpu" ? ov?.cpu_brand : mode === "mem" ? ov?.cpu_brand : disk?.name;
  const title = failed ? "暂时无法采集" : value === undefined ? (ov ? "暂无磁盘数据" : "正在采集数据…") : `${label}${high ? "偏高" : "正常"}`;
  const parts = ov && (mode === "cpu" ? [
    ["当前占用", `${Math.round(ov.cpu_usage)}%`, percent(ov.cpu_usage, 100)], ["空闲", `${100 - percent(ov.cpu_usage, 100)}%`, 100 - percent(ov.cpu_usage, 100)], ["逻辑核心", String(ov.cpu_count), 0],
  ] : mode === "mem" ? [
    ["已用内存", fmtBytes(ov.mem_used), percent(ov.mem_used, ov.mem_total)], ["可用内存", fmtBytes(Math.max(0, ov.mem_total - ov.mem_used)), 100 - percent(ov.mem_used, ov.mem_total)],
    ["交换区已用", fmtBytes(ov.swap_used), 0], ["交换区总量", fmtBytes(ov.swap_total), 0],
  ] : disk ? [
    ["已用空间", fmtBytes(usedDisk), percent(usedDisk, disk.total)], ["可用空间", fmtBytes(disk.available), 100 - percent(usedDisk, disk.total)],
  ] : []) as [string, string, number][] | undefined;
  const values = (data?.samples ?? []).filter((s) => s.at >= Date.now() - range * 1000).flatMap((s) => s[mode] ?? []);
  const hide = () => getCurrentWindow().hide().catch((e) => console.error("无法隐藏监控面板", e));

  return <ThemeProvider theme={theme}><div className="mini-monitor">
    <header className="mini-monitor-head">
      <Typography sx={{ flex: 1, fontWeight: 610, fontSize: 13, whiteSpace: "nowrap" }}>Mac 管家</Typography>
      <ToggleButtonGroup size="small" exclusive value={mode} aria-label="监控指标" onChange={(_, value) => { if (value) { setRankFailed(false); setMode(value); } }}>
        {modes.map(([key, text]) => <ToggleButton value={key} key={key}>{text}</ToggleButton>)}
      </ToggleButtonGroup>
      <IconButton aria-label="监控面板外观" aria-expanded={settingsOpen} aria-controls={settingsOpen ? "mini-appearance" : undefined} onClick={() => setSettingsOpen((open) => !open)} size="small"><TuneRounded sx={{ fontSize: 16 }} /></IconButton>
      <IconButton aria-label="关闭监控面板" onClick={hide} size="small"><CloseRounded sx={{ fontSize: 16 }} /></IconButton>
    </header>
    {settingsOpen && <div id="mini-appearance" className="mini-appearance">
      <Stack direction="row" sx={{ justifyContent: "space-between" }}>
        <Typography variant="caption">面板透明度</Typography>
        <Typography variant="caption">{appearance.transparency}%</Typography>
      </Stack>
      <Slider size="small" value={appearance.transparency} min={0} max={TRANSP_MAX}
        aria-label="面板透明度" getAriaValueText={(value) => `${value}%`}
        onChange={(_, value) => appearance.setTransparency(value as number)} sx={{ py: "8px !important" }} />
      <Stack direction="row" sx={{ justifyContent: "space-between", color: "text.secondary" }}>
        <Typography variant="caption">0% 最浓</Typography>
        <Typography variant="caption">{TRANSP_MAX}% 半透</Typography>
      </Stack>
    </div>}
    <div className="mini-monitor-body">
      <div className="mini-monitor-summary"><h1><i style={{ background: value === undefined || failed ? "var(--muted)" : high ? tone : "var(--load-ok)" }} />{title}</h1><p>{description || "系统实时监控"}</p></div>
      <section className="mini-monitor-section mini-monitor-gauge" aria-label={label}>
        <div className="monitor-dial"><svg viewBox="0 0 110 96" aria-hidden="true"><path d="M20 80a43 43 0 1 1 70 0" fill="none" stroke="var(--track)" strokeWidth="8" strokeLinecap="round" />
          {!!value && <path d="M20 80a43 43 0 1 1 70 0" pathLength="100" fill="none" stroke={tone} strokeWidth="8" strokeLinecap="round" strokeDasharray={`${Math.min(100, value)} 100`} />}</svg>
          <strong>{value === undefined ? "—" : Math.round(value)}{value !== undefined && <small>%</small>}</strong><span>{label}</span></div>
        <div><p>{mode === "cpu" ? "当前负载" : "已用容量"}</p><b>{mode === "cpu" ? value === undefined ? "—" : `${Math.round(value)}%` : mode === "mem" ? ov ? fmtBytes(ov.mem_used) : "—" : disk ? fmtBytes(usedDisk) : "—"}</b>
          <p>{mode === "cpu" ? (ov && `${ov.cpu_count} 个逻辑核心`) : mode === "mem" ? (ov && `总内存 ${fmtBytes(ov.mem_total)}`) : (disk && `总容量 ${fmtBytes(disk.total)}`)}</p></div>
      </section>
      {!!parts?.length && <section className="mini-monitor-section"><h2>{mode === "cpu" ? "处理器" : mode === "mem" ? "内存组成" : "空间组成"}</h2>
        <div className="monitor-bands" aria-hidden="true">{parts.map(([key, , share], index) => share > 0 && <i key={key} style={{ flex: share, background: index === 0 ? tone : "var(--track)" }} />)}</div>
        <div className="monitor-parts">{parts.map(([key, reading]) => <div key={key}><span>{key}</span><b>{reading}</b></div>)}</div>
      </section>}
      <section className="mini-monitor-section">
        <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", mb: 0.6 }}><h2>实时趋势</h2>
          <ToggleButtonGroup exclusive size="small" value={range} aria-label="趋势时间范围" onChange={(_, value) => value && setRange(value)}><ToggleButton value={60}>60 秒</ToggleButton><ToggleButton value={900}>15 分钟</ToggleButton></ToggleButtonGroup>
        </Stack>
        <TrendChart key={`${mode}-${range}`} height={82} series={values.length ? [{ label, color: tone, unit: "%", values }] : []} windowSeconds={range} />
      </section>
      <section className="mini-monitor-section"><h2>{mode === "cpu" ? "CPU 占用排行" : mode === "mem" ? "应用内存排行" : "卷容量"}</h2>
        {mode === "mem" && apps.map((app) => <Rank key={app.path} icon={<img src={iconUrl(app.path, 24)} width={16} height={16} alt="" draggable={false} />} name={app.name} detail={`${app.pids} 个进程`} value={fmtBytes(app.memory)} />)}
        {mode === "cpu" && processes.map((p) => <Rank key={p.pid} icon={<SpeedOutlined sx={{ fontSize: 16 }} />} name={p.name} detail={`PID ${p.pid}`} value={`${p.cpu.toFixed(1)}%`} />)}
        {mode === "disk" && ov?.disks.slice(0, 4).map((volume) => <Rank key={volume.mount} icon={<StorageOutlined sx={{ fontSize: 16 }} />} name={volume.name || volume.mount} detail={`总容量 ${fmtBytes(volume.total)}`} value={`可用 ${fmtBytes(volume.available)}`} />)}
        {!(mode === "mem" ? apps.length : mode === "cpu" ? processes.length : ov?.disks.length) && <p>{rankFailed && mode !== "disk" ? "暂时无法获取排行" : "暂无数据"}</p>}
      </section>
    </div>
    <footer><Button fullWidth color="inherit" startIcon={<MemoryOutlined />} onClick={async () => { await api.openMain(); await hide(); }}>打开 Mac 管家</Button></footer>
  </div></ThemeProvider>;
}

function Rank({ icon, name, detail, value }: { icon: React.ReactNode; name: string; detail: string; value: string }) {
  return <div className="monitor-rank">{icon}<div><strong title={name}>{name}</strong><p>{detail}</p></div><b>{value}</b></div>;
}
