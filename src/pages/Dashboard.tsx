import { useEffect, useRef, useState } from "react";
import {
  Box, IconButton, LinearProgress, Pagination, Skeleton, Stack, Table, TableBody, TableCell, TableHead, TableRow,
  ToggleButton, ToggleButtonGroup, Tooltip, Typography,
} from "@mui/material";
import AddToQueueRounded from "@mui/icons-material/AddToQueueRounded";
import CloseRounded from "@mui/icons-material/CloseRounded";
import { api, errMsg, fmtBytes, iconUrl, type AppMem, type Overview, type ProcInfo } from "../api";
import Sparkline, { TrendChart } from "../components/Sparkline";
import { Section } from "../ui/Glass";
import { useConfirm, useToast } from "../ui/feedback";

const SAMPLE_SECONDS = 2;
const PER_PAGE = 7;
const COLORS = ["var(--chart-blue)", "var(--chart-purple)"];
type Sample = { at: number; apps: Map<string, number> };

function recentValues(history: Sample[], path: string): number[] {
  const values: number[] = [];
  for (let i = history.length - 1; i >= 0; i--) {
    const value = history[i].apps.get(path);
    if (value === undefined) break; // 应用离开榜单时不要补造采样
    values.push(value);
  }
  return values.reverse();
}

export default function Dashboard() {
  const [ov, setOv] = useState<Overview | null>(null);
  const [procs, setProcs] = useState<ProcInfo[]>([]);
  const [apps, setApps] = useState<AppMem[]>([]);
  const [period, setPeriod] = useState<5 | 15>(5);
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
        const [overview, processes, memory] = await Promise.all([api.systemOverview(), api.topProcesses(sort), api.appMemory(5)]);
        if (!alive) return;
        const at = Date.now();
        const sample = { at, apps: new Map(memory.map((app) => [app.path, app.memory])) };
        samples.current = [...samples.current.filter((s) => s.at >= at - 900_000), sample].slice(-451);
        setOv(overview); setProcs(processes); setApps(memory);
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

  const history = samples.current.filter((s) => s.at >= Date.now() - period * 60_000);
  const series = apps.slice(0, 2).map((app, index) => ({ path: app.path, label: app.name, color: COLORS[index], values: recentValues(history, app.path) }));
  const step = 256 * 1024 ** 2;
  const chartMax = Math.max(step, Math.ceil(Math.max(0, ...series.flatMap((s) => s.values)) / step) * step);
  const pageCount = Math.max(1, Math.ceil(procs.length / PER_PAGE));
  const activePage = Math.min(page, pageCount);
  const firstRow = (activePage - 1) * PER_PAGE;

  return (
    <Stack spacing={1.6}>
      <Stack direction="row" spacing={2} sx={{ alignItems: "center", justifyContent: "space-between" }}>
        <Box sx={{ minWidth: 0 }}>
          <Typography color="text.secondary" sx={{ fontSize: 10, letterSpacing: ".16em", fontWeight: 650 }}>MAC 管家 / 性能监控</Typography>
          <Typography component="h1" variant="h1">系统概览</Typography>
        </Box>
        <Stack direction="row" spacing={1} sx={{ alignItems: "center", minWidth: 0 }}>
          <Typography noWrap variant="caption" title={ov ? `${ov.host_name} · ${ov.os_version} · ${ov.cpu_brand}` : undefined}
            sx={{ minWidth: 0, maxWidth: 210, color: "text.secondary", px: 1.25, py: 0.55, border: "1px solid var(--line)", borderRadius: 999, bgcolor: "var(--hover)" }}>
            <StatusDot /> {ov ? `实时采样 · ${ov.host_name}` : "正在采集…"}
          </Typography>
          <Tooltip title="将系统概览放到桌面">
            <IconButton size="small" aria-label="将系统概览放到桌面" onClick={() => toDesktop("overview")}><AddToQueueRounded fontSize="small" /></IconButton>
          </Tooltip>
        </Stack>
      </Stack>

      <Section title="应用内存排行" subtitle="按应用汇总进程，查看当前占用与近期变化" sx={{ p: 2, borderRadius: "17px" }} actions={
        <Stack direction="row" spacing={0.6} sx={{ alignItems: "center" }}>
          <ToggleButtonGroup exclusive size="small" aria-label="趋势时间范围" value={period}
            onChange={(_, value) => { if (value === 5 || value === 15) setPeriod(value); }}>
            <ToggleButton value={5}>5 分钟</ToggleButton><ToggleButton value={15}>15 分钟</ToggleButton>
          </ToggleButtonGroup>
          <Tooltip title="将内存排行放到桌面"><IconButton size="small" aria-label="将内存排行放到桌面" onClick={() => toDesktop("memory")}><AddToQueueRounded fontSize="small" /></IconButton></Tooltip>
        </Stack>
      }>
        <Box sx={{ display: "grid", gridTemplateColumns: "minmax(0, 1.45fr) minmax(0, 1fr)", gap: 1.75 }}>
          <Box sx={{ px: 1.4, pt: 1.1, pb: 0.6, borderRadius: "12px", border: "1px solid var(--line)", background: "var(--chart-surface)" }}>
            <Stack direction="row" spacing={0.8} sx={{ alignItems: "flex-end", justifyContent: "space-between" }}>
              <Box><Typography variant="caption" color="text.secondary">系统内存</Typography>
                <Typography sx={{ fontSize: 22, fontWeight: 720, whiteSpace: "nowrap", letterSpacing: "-.02em" }}>
                  {ov ? fmtBytes(ov.mem_used) : "—"} <Box component="span" sx={{ fontSize: 10, color: "text.secondary", fontWeight: 500 }}>{ov && `/ ${fmtBytes(ov.mem_total)}`}</Box>
                </Typography>
              </Box>
              <Stack spacing={0.2} sx={{ minWidth: 0, maxWidth: "48%", pb: 0.5 }}>
                {series.map((line) => <Typography key={line.path} noWrap title={line.label} variant="caption" color="text.secondary" sx={{ fontSize: 10 }}><Box component="span" sx={{ display: "inline-block", width: 9, height: 2, verticalAlign: "middle", mr: 0.5, bgcolor: line.color }} />{line.label}</Typography>)}
              </Stack>
            </Stack>
            <TrendChart series={series} max={chartMax} height={135} intervalSec={SAMPLE_SECONDS} formatValue={fmtBytes} windowSeconds={period * 60} />
          </Box>
          <Box sx={{ minWidth: 0, fontVariantNumeric: "tabular-nums" }}>
            <Box sx={memoryRow}><Typography variant="caption" color="text.secondary">应用</Typography><Typography variant="caption" color="text.secondary">趋势</Typography><Typography align="right" variant="caption" color="text.secondary">内存占用</Typography></Box>
            {apps.map((app, index) => (
              <Box key={app.path} sx={{ ...memoryRow, minHeight: 33, borderTop: "1px solid var(--line)" }}>
                <Stack direction="row" spacing={0.8} sx={{ minWidth: 0, alignItems: "center" }} title={`${app.path} · ${app.pids} 个进程`}>
                  <Box component="img" src={iconUrl(app.path, 32)} alt="" draggable={false} sx={{ width: 20, height: 20, flexShrink: 0 }} />
                  <Typography variant="body2" noWrap>{app.name}</Typography>
                </Stack>
                <Box sx={{ height: 16 }}><Sparkline height={16} color={COLORS[index === 1 ? 1 : 0]} values={recentValues(history, app.path)} dot={false} glow={false} /></Box>
                <Typography variant="caption" sx={{ textAlign: "right", fontWeight: 700, whiteSpace: "nowrap" }}>{fmtBytes(app.memory)}</Typography>
              </Box>
            ))}
            {!ov && <Skeleton height={145} />}
            {ov && !apps.length && <Typography variant="caption" color="text.secondary">暂无应用内存数据</Typography>}
          </Box>
        </Box>
      </Section>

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
  );
}

const memoryRow = { display: "grid", gridTemplateColumns: "minmax(0, 1fr) 36px 62px", alignItems: "center", gap: 0.75, px: 0.3, py: 0.25 };

function StatusDot({ high = false, label }: { high?: boolean; label?: string }) {
  const color = high ? "var(--load-high)" : "var(--load-ok)";
  return <Box component="span" role={label ? "img" : undefined} aria-label={label} aria-hidden={!label || undefined}
    sx={{ display: "inline-block", width: 6, height: 6, flexShrink: 0, borderRadius: "50%", bgcolor: color, boxShadow: `0 0 7px color-mix(in srgb, ${color} 55%, transparent)`, verticalAlign: "middle" }} />;
}
