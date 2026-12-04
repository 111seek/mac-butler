import { useEffect, useRef, useState } from "react";
import {
  Box, Button, IconButton, LinearProgress, Pagination, Skeleton, Stack, Table, TableBody, TableCell, TableHead, TableRow,
  ToggleButton, ToggleButtonGroup, Tooltip, Typography,
} from "@mui/material";
import AddToQueueRounded from "@mui/icons-material/AddToQueueRounded";
import CloseRounded from "@mui/icons-material/CloseRounded";
import MonitorOutlined from "@mui/icons-material/MonitorOutlined";
import MemoryOutlined from "@mui/icons-material/MemoryOutlined";
import StorageOutlined from "@mui/icons-material/StorageOutlined";
import SpeedOutlined from "@mui/icons-material/SpeedOutlined";
import CleaningServicesOutlined from "@mui/icons-material/CleaningServicesOutlined";
import FindInPageOutlined from "@mui/icons-material/FindInPageOutlined";
import PowerSettingsNewOutlined from "@mui/icons-material/PowerSettingsNewOutlined";
import DashboardCustomizeOutlined from "@mui/icons-material/DashboardCustomizeOutlined";
import { api, errMsg, fmtBytes, fmtDate, type AppMem, type MoveOp, type Overview, type ProcInfo } from "../api";
import Sparkline, { TrendChart } from "../components/Sparkline";
import { Section } from "../ui/Glass";
import { useConfirm, useToast } from "../ui/feedback";
import { SAMPLE_SECONDS, useSystemLoad } from "../ui/SystemLoad";

const PER_PAGE = 7;
const COLORS = ["var(--chart-blue)", "var(--chart-purple)"];
type Sample = { at: number; apps: Map<string, number> };
type Destination = "cleaner" | "large" | "startup" | "desktop";

function recentValues(history: Sample[], path: string): number[] {
  const values: number[] = [];
  for (let i = history.length - 1; i >= 0; i--) {
    const value = history[i].apps.get(path);
    if (value === undefined) break; // 应用离开榜单时不要补造采样
    values.push(value);
  }
  return values.reverse();
}

export default function Dashboard({ onNavigate, period, onPeriodChange }: {
  onNavigate: (target: Destination) => void; period: 5 | 15; onPeriodChange: (period: 5 | 15) => void;
}) {
  const { overview: ov, history: loadHistory, failed: loadFailed } = useSystemLoad();
  const [procs, setProcs] = useState<ProcInfo[]>([]);
  const [apps, setApps] = useState<AppMem[]>([]);
  const [sort, setSort] = useState<"cpu" | "memory">("memory");
  const [page, setPage] = useState(1);
  const samples = useRef<Sample[]>([]);
  const confirm = useConfirm();
  const toast = useToast();

  useEffect(() => {
    let alive = true;
    let pending = false;
    let lastError = "";
    async function tick() {
      if (pending) return;
      pending = true;
      try {
        const [processes, memory] = await Promise.all([api.topProcesses(sort), api.appMemory(5)]);
        if (!alive) return;
        const at = Date.now();
        const sample = { at, apps: new Map(memory.map((app) => [app.path, app.memory])) };
        samples.current = [...samples.current.filter((s) => s.at >= at - 900_000), sample].slice(-451);
        setProcs(processes); setApps(memory);
        lastError = "";
      } catch (e) {
        const message = errMsg(e);
        if (alive && lastError !== message) toast(message, { severity: "error" });
        lastError = message;
      } finally {
        pending = false;
      }
    }
    void tick();
    const timer = setInterval(tick, SAMPLE_SECONDS * 1000);
    return () => { alive = false; clearInterval(timer); };
  }, [sort, toast]);

  async function kill(p: ProcInfo) {
    if (!(await confirm({ title: `结束进程「${p.name}」？`, message: `PID ${p.pid}，未保存的数据可能丢失。`, ok: "结束进程", danger: true }))) return;
    try { await api.killProcess(p.pid); setProcs((list) => list.filter((item) => item.pid !== p.pid)); toast(`已结束 ${p.name}`); }
    catch (e) { toast(errMsg(e), { severity: "error" }); }
  }

  async function toDesktop(kind: "overview" | "memory") {
    try { await api.createWidget(kind); toast(`已把${kind === "overview" ? "系统概览" : "内存排行"}放到桌面`); }
    catch (e) { toast(errMsg(e), { severity: "error" }); }
  }

  const cutoff = Date.now() - period * 60_000;
  const history = samples.current.filter((s) => s.at >= cutoff);
  const trend = loadHistory.filter((s) => s.at >= cutoff);
  const series = [
    { label: "CPU", color: COLORS[0], unit: "%", values: trend.map((s) => s.cpu) },
    { label: "内存", color: COLORS[1], unit: "%", values: trend.map((s) => s.memory) },
  ];
  const disk = ov?.disks.find((d) => d.mount === "/") ?? ov?.disks[0];
  const used = disk?.total ? Math.max(0, Math.min(100, (1 - disk.available / disk.total) * 100)) : 0;
  const pageCount = Math.max(1, Math.ceil(procs.length / PER_PAGE));
  const activePage = Math.min(page, pageCount);
  const firstRow = (activePage - 1) * PER_PAGE;

  return (
    <div className="warm-dashboard">
    <Stack spacing={1.6}>
      <Stack direction="row" spacing={2} sx={{ alignItems: "center", justifyContent: "space-between" }}>
        <Box sx={{ minWidth: 0 }}>
          <Typography color="text.secondary" sx={{ fontSize: 10, letterSpacing: ".16em", fontWeight: 650 }}>MAC 管家 / 性能监控</Typography>
          <Typography component="h1" variant="h1">系统概览</Typography>
        </Box>
        <Stack direction="row" spacing={1} sx={{ alignItems: "center", minWidth: 0 }}>
          <Typography noWrap variant="caption" title={ov ? `${ov.host_name} · ${ov.os_version} · ${ov.cpu_brand}` : undefined}
            sx={{ minWidth: 0, maxWidth: 210, color: "text.secondary", px: 1.25, py: 0.55, border: "1px solid var(--line)", borderRadius: 999, bgcolor: "var(--hover)" }}>
            {!loadFailed && <StatusDot />} {loadFailed ? "采样暂不可用" : ov ? `实时采样 · ${ov.host_name}` : "正在采集…"}
          </Typography>
          <Tooltip title="将系统概览放到桌面">
            <IconButton size="small" aria-label="将系统概览放到桌面" onClick={() => toDesktop("overview")}><AddToQueueRounded fontSize="small" /></IconButton>
          </Tooltip>
        </Stack>
      </Stack>

      <Section sx={{ p: 1.4, borderRadius: "18px" }}>
        <Box sx={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}>
          <Metric icon={SpeedOutlined} label="CPU 占用" value={ov ? `${ov.cpu_usage.toFixed(0)}%` : "—"} />
          <Metric icon={MemoryOutlined} label="内存占用" value={ov ? fmtBytes(ov.mem_used) : "—"} detail={ov && `/ ${fmtBytes(ov.mem_total)}`} />
          <Metric icon={StorageOutlined} label="磁盘剩余" value={disk ? fmtBytes(disk.available) : "—"} />
        </Box>
      </Section>

      <Section title="系统负载趋势" subtitle="实时采样 · CPU 与内存占用率" sx={{ p: 2 }} actions={
        <Stack direction="row" spacing={0.6} sx={{ alignItems: "center" }}>
          <ToggleButtonGroup exclusive size="small" aria-label="趋势时间范围" value={period}
            onChange={(_, value) => { if (value === 5 || value === 15) onPeriodChange(value); }}>
            <ToggleButton value={5}>5 分钟</ToggleButton><ToggleButton value={15}>15 分钟</ToggleButton>
          </ToggleButtonGroup>
        </Stack>
      }>
        <Box className="warm-load-chart">
          <Stack direction="row" spacing={1.5} sx={{ justifyContent: "flex-end", pb: 0.4 }}>
            {series.map((line) => <Typography key={line.label} variant="caption" color="text.secondary"><Box component="span" sx={{ display: "inline-block", width: 6, height: 6, borderRadius: "50%", mr: 0.6, bgcolor: line.color }} />{line.label}</Typography>)}
          </Stack>
          <TrendChart series={series} height={155} intervalSec={SAMPLE_SECONDS} windowSeconds={period * 60} />
        </Box>
      </Section>

      <Box sx={{ display: "grid", gridTemplateColumns: "minmax(0, 62fr) minmax(0, 38fr)", gap: 1.6 }}>
        <Section title="应用内存排行" sx={{ p: 1.65, borderRadius: "18px" }} actions={
          <Tooltip title="将内存排行放到桌面"><IconButton size="small" aria-label="将内存排行放到桌面" onClick={() => toDesktop("memory")}><AddToQueueRounded fontSize="small" /></IconButton></Tooltip>
        }>
          <Box sx={{ minWidth: 0, fontVariantNumeric: "tabular-nums" }}>
            <Box sx={memoryRow}><Typography variant="caption" color="text.secondary">应用</Typography><Typography variant="caption" color="text.secondary">趋势</Typography><Typography align="right" variant="caption" color="text.secondary">内存占用</Typography></Box>
            {apps.map((app, index) => (
              <Box key={app.path} sx={{ ...memoryRow, minHeight: 33, borderTop: "1px solid var(--line)" }}>
                <Stack direction="row" spacing={0.8} sx={{ minWidth: 0, alignItems: "center" }} title={`${app.path} · ${app.pids} 个进程`}>
                  <Typography variant="body2" noWrap>{app.name}</Typography>
                </Stack>
                <Box sx={{ height: 16 }}><Sparkline height={16} color={COLORS[index === 1 ? 1 : 0]} values={recentValues(history, app.path)} dot={false} glow={false} /></Box>
                <Typography variant="caption" sx={{ textAlign: "right", fontWeight: 700, whiteSpace: "nowrap" }}>{fmtBytes(app.memory)}</Typography>
              </Box>
            ))}
            {!ov && <Skeleton height={145} />}
            {ov && !apps.length && <Typography variant="caption" color="text.secondary">暂无应用内存数据</Typography>}
          </Box>
        </Section>
        <Section title="磁盘容量" subtitle={disk?.name} sx={{ p: 1.65, borderRadius: "18px" }}>
          <Typography sx={{ fontSize: 29, fontWeight: 500 }}>{disk ? `${used.toFixed(0)}%` : "—"}</Typography>
          <LinearProgress aria-label="磁盘已用比例" variant="determinate" value={used} sx={{ height: 4, my: 1.25, "& .MuiLinearProgress-bar": { bgcolor: "var(--warm-ink)" } }} />
          <Stack spacing={0.7}>
            <Capacity label="可用空间" value={disk ? fmtBytes(disk.available) : "—"} />
            <Capacity label="总容量" value={disk ? fmtBytes(disk.total) : "—"} />
          </Stack>
        </Section>
      </Box>

      <Section pad={false} title="资源占用 Top 15" subtitle="状态灯显示 CPU 负载" sx={{ borderRadius: "17px" }} actions={
        <Stack direction="row" spacing={1.4} sx={{ alignItems: "center" }}>
          <Typography variant="caption" color="text.secondary" noWrap><StatusDot /> 正常</Typography>
          <Typography variant="caption" color="text.secondary" noWrap><StatusDot high /> 高负载</Typography>
          <ToggleButtonGroup size="small" exclusive aria-label="进程排序" value={sort}
            onChange={(_, value) => { if (value === "cpu" || value === "memory") { setSort(value); setPage(1); } }}>
            <ToggleButton value="memory">按内存</ToggleButton><ToggleButton value="cpu">按 CPU</ToggleButton>
          </ToggleButtonGroup>
        </Stack>
      }>
        <Table size="small" aria-label="资源占用前 15 个进程" sx={{ mt: 1.3, tableLayout: "fixed", "& .MuiTableCell-root": { py: 0.5 } }}>
          <TableHead><TableRow><TableCell sx={{ width: "36%" }}>进程名称</TableCell><TableCell sx={{ width: "13%" }}>PID</TableCell><TableCell>CPU 占用</TableCell><TableCell align="right" sx={{ width: "19%" }}>内存占用</TableCell><TableCell align="center" sx={{ width: 62 }}>关闭</TableCell></TableRow></TableHead>
          <TableBody>
            {procs.slice(firstRow, firstRow + PER_PAGE).map((p) => {
              const high = p.cpu >= 75;
              return <TableRow key={p.pid} hover>
                <TableCell><Stack direction="row" spacing={0.85} sx={{ alignItems: "center", minWidth: 0 }}><StatusDot high={high} label={high ? "高负载" : "正常"} /><Typography variant="body2" noWrap title={p.name}>{p.name}</Typography></Stack></TableCell>
                <TableCell sx={{ color: "text.secondary" }}>{p.pid}</TableCell>
                <TableCell><Stack direction="row" spacing={0.85} sx={{ alignItems: "center" }}>
                  <LinearProgress aria-label={`${p.name} CPU 占用`} variant="determinate" value={Math.min(100, Math.max(0, p.cpu))} sx={{ width: "min(44px, 32%)", height: 3, "& .MuiLinearProgress-bar": { bgcolor: high ? "var(--load-high)" : "var(--load-ok)" } }} />
                  <Box component="span" sx={{ whiteSpace: "nowrap" }}>{p.cpu.toFixed(1)}%</Box>
                </Stack></TableCell>
                <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>{fmtBytes(p.memory)}</TableCell>
                <TableCell align="center"><IconButton size="small" disabled={p.pid <= 0} aria-label={`结束进程 ${p.name}`} onClick={() => kill(p)} sx={{ p: 0.4, border: "1px solid var(--line)", borderRadius: "6px", "&:hover": { color: "var(--load-high)" } }}><CloseRounded sx={{ fontSize: 12 }} /></IconButton></TableCell>
              </TableRow>;
            })}
            {!procs.length && <TableRow><TableCell colSpan={5}>{ov ? "暂无进程数据" : <Skeleton />}</TableCell></TableRow>}
          </TableBody>
        </Table>
        <Stack direction="row" sx={{ minHeight: 35, px: 2, py: 0.5, alignItems: "center", justifyContent: "space-between", borderTop: "1px solid var(--line)" }}>
          <Typography variant="caption" color="text.secondary">{procs.length ? `${firstRow + 1}–${Math.min(firstRow + PER_PAGE, procs.length)} / ${procs.length} 个进程` : "—"}</Typography>
          {pageCount > 1 && <Pagination count={pageCount} page={activePage} onChange={(_, value) => setPage(value)} size="small" shape="rounded" aria-label="进程列表分页" />}
        </Stack>
      </Section>
    </Stack>
    <DevicePanel overview={ov} onNavigate={onNavigate} />
    </div>
  );
}

const memoryRow = { display: "grid", gridTemplateColumns: "minmax(0, 1fr) 36px 62px", alignItems: "center", gap: 0.75, px: 0.3, py: 0.25 };

function Metric({ icon: Icon, label, value, detail }: { icon: typeof SpeedOutlined; label: string; value: string; detail?: string | null }) {
  return <Stack direction="row" spacing={0.9} sx={{ px: 0.9, alignItems: "center", minWidth: 0, "& + &": { borderLeft: "1px solid var(--line)" } }}>
    <Box sx={{ width: 30, height: 30, flexShrink: 0, borderRadius: "50%", border: "1px solid var(--glass-line)", display: "grid", placeItems: "center", color: "text.secondary" }}><Icon sx={{ fontSize: 16 }} /></Box>
    <Box sx={{ minWidth: 0 }}><Typography variant="caption" color="text.secondary" noWrap component="div">{label}</Typography>
      <Typography noWrap title={`${value}${detail ? ` ${detail}` : ""}`} sx={{ fontSize: 17, fontWeight: 500 }}>{value} {detail && <Box component="span" sx={{ fontSize: 10, color: "text.secondary" }}>{detail}</Box>}</Typography>
    </Box>
  </Stack>;
}

function Capacity({ label, value }: { label: string; value: string }) {
  return <Stack direction="row" sx={{ justifyContent: "space-between", gap: 0.75 }}><Typography variant="caption" color="text.secondary">{label}</Typography><Typography variant="caption" noWrap>{value}</Typography></Stack>;
}

const quick = [
  ["cleaner", "垃圾清理", CleaningServicesOutlined], ["large", "大文件", FindInPageOutlined],
  ["startup", "启动项", PowerSettingsNewOutlined], ["desktop", "桌面集合", DashboardCustomizeOutlined],
] as const;

function DevicePanel({ overview, onNavigate }: { overview: Overview | null; onNavigate: (target: Destination) => void }) {
  const [moves, setMoves] = useState<MoveOp[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    let alive = true;
    api.recentMoves().then((rows) => { if (alive) setMoves(rows); }).catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, []);
  const minutes = Math.floor((overview?.uptime ?? 0) / 60);
  const uptime = minutes >= 1440 ? `${Math.floor(minutes / 1440)} 天 ${Math.floor(minutes % 1440 / 60)} 小时`
    : minutes >= 60 ? `${Math.floor(minutes / 60)} 小时 ${minutes % 60} 分钟` : `${minutes} 分钟`;
  return <Section sx={{ p: 1.8 }}>
    <Stack component="aside" spacing={1.55} aria-label="设备状态与操作">
      <Stack direction="row" spacing={1.1} sx={{ alignItems: "center", minWidth: 0 }}>
        <Box sx={{ display: "grid", placeItems: "center", width: 38, height: 38, border: "1px solid var(--glass-line)", borderRadius: "50%", flexShrink: 0 }}><MonitorOutlined sx={{ fontSize: 19, color: "text.secondary" }} /></Box>
        <Box sx={{ minWidth: 0 }}><Typography variant="subtitle2">本机</Typography><Typography noWrap component="div" variant="caption" color="text.secondary" title={overview?.host_name}>{overview?.host_name || "正在读取设备信息…"}</Typography></Box>
      </Stack>
      <Box sx={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 0.5, textAlign: "center" }}>
        {quick.map(([key, label, Icon]) => <Stack key={key} spacing={0.45} sx={{ alignItems: "center" }}>
          <IconButton aria-label={label} onClick={() => onNavigate(key)} sx={{ border: "1px solid var(--glass-line)", width: 39, height: 39, borderRadius: "12px" }}><Icon sx={{ fontSize: 18 }} /></IconButton>
          <Typography variant="caption" color="text.secondary" noWrap sx={{ fontSize: 10 }}>{label}</Typography>
        </Stack>)}
      </Box>
      <Box component="figure" className="warm-device-art" sx={{ m: 0 }}>
        <svg viewBox="0 0 320 200" aria-hidden="true">
          <defs><linearGradient id="warm-device-metal" x2=".8" y2="1"><stop stopColor="#b3a18e"/><stop offset="1" stopColor="#46372a"/></linearGradient><radialGradient id="warm-device-screen"><stop stopColor="#635140"/><stop offset="1" stopColor="#211912"/></radialGradient></defs>
          <g transform="translate(30 11) rotate(-9 139 70)"><rect x="42" y="12" width="205" height="122" rx="8" fill="url(#warm-device-metal)"/><rect x="47" y="17" width="195" height="113" rx="5" fill="url(#warm-device-screen)"/><path d="M48 119c39-16 67-49 115-48 29 1 52-14 78-27v84H48z" fill="#d4b098" opacity=".15"/><path d="M42 133h205l28 13H17z" fill="url(#warm-device-metal)"/><path d="M17 146h258l-15 5H34z" fill="#6d5b4c"/></g>
        </svg>
        <figcaption><Typography variant="caption" sx={{ color: "#ded1c3" }}>连续运行时间</Typography><Typography sx={{ fontSize: 25, fontWeight: 500 }}>{overview ? uptime : "—"}</Typography><Typography noWrap component="div" variant="caption" sx={{ color: "#ded1c3" }}>{overview?.cpu_brand || "Mac"}{overview?.os_version ? ` · ${overview.os_version}` : ""}</Typography></figcaption>
      </Box>
      <Box sx={{ pt: 1.1, borderTop: "1px solid var(--line)" }}>
        <Typography variant="h2" sx={{ mb: 0.65 }}>最近文件移动</Typography>
        {failed ? <Typography variant="caption" color="text.secondary">无法读取移动记录</Typography> : !moves ? <Skeleton /> : !moves.length ? <Typography variant="caption" color="text.secondary">暂无文件移动记录</Typography> : moves.slice(0, expanded ? 10 : 3).map((move) =>
          <Stack key={move.id} direction="row" spacing={0.8} sx={{ justifyContent: "space-between", alignItems: "center", py: 0.8, borderBottom: "1px solid var(--line)" }}>
            <Typography variant="body2" noWrap title={move.name}>{move.name}</Typography><Typography variant="caption" color="text.secondary" noWrap>{fmtDate(move.time)}</Typography>
          </Stack>)}
      </Box>
      {moves && moves.length > 3 && <Button variant="outlined" color="inherit" fullWidth aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? "收起最近记录" : "查看更多记录"}</Button>}
    </Stack>
  </Section>;
}

function StatusDot({ high = false, label }: { high?: boolean; label?: string }) {
  const color = high ? "var(--load-high)" : "var(--load-ok)";
  return <Box component="span" role={label ? "img" : undefined} aria-label={label} aria-hidden={!label || undefined}
    sx={{ display: "inline-block", width: 6, height: 6, flexShrink: 0, borderRadius: "50%", bgcolor: color, verticalAlign: "middle" }} />;
}
