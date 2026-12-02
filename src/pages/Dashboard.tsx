import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Box, Button, CircularProgress, IconButton, LinearProgress, Skeleton, Stack, Table, TableBody, TableCell, TableHead, TableRow,
  ToggleButton, ToggleButtonGroup, Tooltip, Typography,
} from "@mui/material";
import FavoriteRounded from "@mui/icons-material/FavoriteRounded";
import MemoryRounded from "@mui/icons-material/MemoryRounded";
import DeveloperBoardRounded from "@mui/icons-material/DeveloperBoardRounded";
import StorageRounded from "@mui/icons-material/StorageRounded";
import AddToQueueRounded from "@mui/icons-material/AddToQueueRounded";
import CloseRounded from "@mui/icons-material/CloseRounded";
import { api, AppMem, errMsg, fmtBytes, iconUrl, Overview, ProcInfo } from "../api";
import Sparkline, { pushHistory, TrendChart } from "../components/Sparkline";
import { IconTile, levelColor, PageHeader, Section } from "../ui/Glass";
import { useConfirm, useToast } from "../ui/feedback";

const HIST = 60; // 2 秒一次，约 2 分钟
const CPU_C = "#3b6cff";
const MEM_C = "#a855f7";

export default function Dashboard() {
  const [ov, setOv] = useState<Overview | null>(null);
  const [procs, setProcs] = useState<ProcInfo[]>([]);
  const [appMem, setAppMem] = useState<AppMem[]>([]);
  const memHist = useRef(new Map<string, number[]>());
  const sys = useRef<{ cpu: number[]; mem: number[] }>({ cpu: [], mem: [] });
  const [sortBy, setSortBy] = useState<"cpu" | "memory">("memory");
  const confirm = useConfirm();
  const toast = useToast();

  useEffect(() => {
    let alive = true;
    const tick = async () => {
      try {
        const [o, p, m] = await Promise.all([api.systemOverview(), api.topProcesses(sortBy), api.appMemory(6)]);
        if (!alive) return;
        const h = sys.current;
        h.cpu.push(o.cpu_usage); h.mem.push((o.mem_used / o.mem_total) * 100);
        if (h.cpu.length > HIST) { h.cpu.shift(); h.mem.shift(); }
        pushHistory(memHist.current, m);
        setOv(o); setProcs(p); setAppMem(m);
      } catch (e) { if (alive) toast(errMsg(e), { severity: "error" }); }
    };
    tick();
    const t = setInterval(tick, 2000);
    return () => { alive = false; clearInterval(t); };
  }, [sortBy]);

  const kill = async (p: ProcInfo) => {
    if (!(await confirm({ title: `结束进程「${p.name}」？`, message: `PID ${p.pid}，未保存的数据可能丢失。`, ok: "结束进程", danger: true }))) return;
    try { await api.killProcess(p.pid); toast(`已结束 ${p.name}`); } catch (e) { toast(errMsg(e), { severity: "error" }); }
  };
  const toDesktop = async (kind: "overview" | "memory", label: string) => {
    try { await api.createWidget(kind); toast(`已把${label}放到桌面`); } catch (e) { toast(errMsg(e), { severity: "error" }); }
  };

  if (!ov) {
    return (
      <>
        <PageHeader title="系统概览" subtitle="正在采集…" />
        <Box sx={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 2 }}>
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} variant="rounded" height={128} sx={{ borderRadius: "20px" }} />)}
        </Box>
      </>
    );
  }
  const memPct = (ov.mem_used / ov.mem_total) * 100;
  const disk = ov.disks.find((d) => d.mount === "/") ?? ov.disks[0];
  const diskPct = disk ? ((disk.total - disk.available) / disk.total) * 100 : 0;
  const score = Math.round(100 - (ov.cpu_usage * 0.3 + memPct * 0.3 + diskPct * 0.4) / 2);

  return (
    <>
      <PageHeader
        title="系统概览"
        subtitle={`${ov.host_name} · ${ov.os_version} · ${ov.cpu_brand} · 已运行 ${fmtUptime(ov.uptime)}`}
        actions={<Button variant="outlined" color="inherit" size="small" startIcon={<AddToQueueRounded />} onClick={() => toDesktop("overview", "系统概览")}>放到桌面</Button>}
      />

      <Box sx={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 2 }}>
        <ScoreCard score={score} />
        <StatCard icon={<DeveloperBoardRounded />} color={CPU_C} title="CPU" value={ov.cpu_usage.toFixed(0)} unit="%" pct={ov.cpu_usage} sub={`${ov.cpu_count} 核`} />
        <StatCard icon={<MemoryRounded />} color={MEM_C} title="内存" value={memPct.toFixed(0)} unit="%" pct={memPct} sub={`${fmtBytes(ov.mem_used)} / ${fmtBytes(ov.mem_total)}`} />
        {disk && <StatCard icon={<StorageRounded />} color="#14b8a6" title="磁盘" value={diskPct.toFixed(0)} unit="%" pct={diskPct} sub={`可用 ${fmtBytes(disk.available)}`} />}
      </Box>

      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", lg: "1.45fr 1fr" }, gap: 2, mt: 2 }}>
        <Section
          title="实时负载"
          subtitle="最近 2 分钟 · 每 2 秒采样"
          actions={
            <Stack direction="row" spacing={1.5}>
              <Legend color={CPU_C} label="CPU" value={`${ov.cpu_usage.toFixed(0)}%`} />
              <Legend color={MEM_C} label="内存" value={`${memPct.toFixed(0)}%`} />
            </Stack>
          }
        >
          <Box sx={{ color: "text.primary", mt: 1 }}>
            <TrendChart
              height={210}
              series={[
                { label: "CPU", color: CPU_C, values: sys.current.cpu, unit: "%" },
                { label: "内存", color: MEM_C, values: sys.current.mem, unit: "%" },
              ]}
            />
          </Box>
        </Section>

        <Section
          title="应用内存排行"
          subtitle="按应用汇总所有子进程"
          actions={
            <Tooltip title="放到桌面">
              <IconButton size="small" onClick={() => toDesktop("memory", "内存排行")}><AddToQueueRounded fontSize="small" /></IconButton>
            </Tooltip>
          }
        >
          <Stack spacing={1.25}>
            {appMem.map((a, i) => (
              <Stack key={a.path} direction="row" spacing={1.25} sx={{ alignItems: "center" }} title={`${a.path} · ${a.pids} 个进程`}>
                <Typography variant="caption" color="text.secondary" sx={{ width: 14, textAlign: "right", fontWeight: 700 }}>{i + 1}</Typography>
                <img src={iconUrl(a.path, 32)} width={26} height={26} draggable={false} alt="" />
                <Box sx={{ width: 108, minWidth: 0 }}>
                  <Typography variant="body2" noWrap sx={{ fontWeight: 600 }}>{a.name}</Typography>
                  <Typography variant="caption" color="text.secondary">{a.pids} 个进程</Typography>
                </Box>
                <Box sx={{ flex: 1, height: 28, minWidth: 60 }}>
                  <Sparkline values={memHist.current.get(a.path) ?? [a.memory]} max={appMem[0]?.memory} color={i === 0 ? MEM_C : CPU_C} height={28} />
                </Box>
                <Typography variant="body2" sx={{ width: 72, textAlign: "right", fontVariantNumeric: "tabular-nums", fontWeight: 600 }}>{fmtBytes(a.memory)}</Typography>
              </Stack>
            ))}
            {!appMem.length && [0, 1, 2, 3].map((i) => <Skeleton key={i} height={32} />)}
          </Stack>
        </Section>
      </Box>

      <Section
        sx={{ mt: 2 }}
        pad={false}
        title="资源占用 Top 15"
        actions={
          <ToggleButtonGroup size="small" exclusive value={sortBy} onChange={(_, v) => v && setSortBy(v)}>
            <ToggleButton value="memory">按内存</ToggleButton>
            <ToggleButton value="cpu">按 CPU</ToggleButton>
          </ToggleButtonGroup>
        }
      >
        <Table size="small" sx={{ mt: 1.5 }}>
          <TableHead>
            <TableRow><TableCell>进程</TableCell><TableCell>PID</TableCell><TableCell sx={{ width: 180 }}>CPU</TableCell><TableCell align="right">内存</TableCell><TableCell sx={{ width: 48 }} /></TableRow>
          </TableHead>
          <TableBody>
            {procs.map((p) => (
              <TableRow key={p.pid} hover>
                <TableCell sx={{ fontWeight: 600 }}>{p.name}</TableCell>
                <TableCell sx={{ color: "text.secondary", fontVariantNumeric: "tabular-nums" }}>{p.pid}</TableCell>
                <TableCell>
                  <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                    <LinearProgress variant="determinate" value={Math.min(p.cpu, 100)}
                      sx={{ flex: 1, height: 4, "& .MuiLinearProgress-bar": { bgcolor: levelColor(p.cpu) } }} />
                    <Box component="span" sx={{ width: 44, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{p.cpu.toFixed(1)}%</Box>
                  </Stack>
                </TableCell>
                <TableCell align="right" sx={{ fontVariantNumeric: "tabular-nums" }}>{fmtBytes(p.memory)}</TableCell>
                <TableCell padding="none" align="center">
                  <Tooltip title="结束进程">
                    <IconButton size="small" onClick={() => kill(p)} sx={{ color: "text.secondary", "&:hover": { color: "error.main" } }}>
                      <CloseRounded fontSize="small" />
                    </IconButton>
                  </Tooltip>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Section>
    </>
  );
}

function Legend({ color, label, value }: { color: string; label: string; value: string }) {
  return (
    <Stack direction="row" spacing={0.75} sx={{ alignItems: "center" }}>
      <Box sx={{ width: 10, height: 10, borderRadius: "3px", bgcolor: color, boxShadow: `0 0 8px ${color}` }} />
      <Typography variant="caption" color="text.secondary">{label}</Typography>
      <Typography variant="caption" sx={{ fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{value}</Typography>
    </Stack>
  );
}

function StatCard({ icon, color, title, value, unit, pct, sub }: {
  icon: ReactNode; color: string; title: string; value: string; unit: string; pct: number; sub: string;
}) {
  const lv = levelColor(pct);
  return (
    <Section>
      <Stack direction="row" spacing={1.25} sx={{ alignItems: "center" }}>
        <IconTile color={color} size={34}>{icon}</IconTile>
        <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600 }}>{title}</Typography>
      </Stack>
      <Typography sx={{ fontSize: 32, fontWeight: 700, mt: 1.25, lineHeight: 1.1, fontVariantNumeric: "tabular-nums" }}>
        {value}<Box component="span" sx={{ fontSize: 15, color: "text.secondary", ml: 0.25 }}>{unit}</Box>
      </Typography>
      <LinearProgress variant="determinate" value={Math.min(pct, 100)}
        sx={{ my: 1.25, "& .MuiLinearProgress-bar": { background: `linear-gradient(90deg, ${color}, ${lv})` } }} />
      <Typography variant="caption" color="text.secondary" noWrap component="div">{sub}</Typography>
    </Section>
  );
}

function ScoreCard({ score }: { score: number }) {
  const c = score > 80 ? "#34c759" : score > 60 ? "#ff9f0a" : "#ff3b30";
  const label = score > 80 ? "运行良好" : score > 60 ? "略有压力" : "负载较高";
  return (
    <Section>
      <Stack direction="row" spacing={2} sx={{ alignItems: "center", height: "100%" }}>
        <Box sx={{ position: "relative", width: 84, height: 84, flexShrink: 0 }}>
          <CircularProgress variant="determinate" value={100} size={84} thickness={4.5} sx={{ position: "absolute", color: "var(--track)" }} />
          <CircularProgress variant="determinate" value={score} size={84} thickness={4.5}
            sx={{ position: "absolute", color: c, filter: `drop-shadow(0 0 6px ${c})`, "& circle": { strokeLinecap: "round" } }} />
          <Box sx={{ position: "absolute", inset: 0, display: "grid", placeItems: "center" }}>
            <Typography sx={{ fontSize: 26, fontWeight: 750, fontVariantNumeric: "tabular-nums" }}>{score}</Typography>
          </Box>
        </Box>
        <Box>
          <Stack direction="row" spacing={0.75} sx={{ alignItems: "center" }}>
            <FavoriteRounded sx={{ fontSize: 16, color: c }} />
            <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600 }}>健康分</Typography>
          </Stack>
          <Typography variant="h3" sx={{ mt: 0.5 }}>{label}</Typography>
          <Typography variant="caption" color="text.secondary">综合 CPU、内存、磁盘</Typography>
        </Box>
      </Stack>
    </Section>
  );
}

function fmtUptime(s: number) {
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  return d ? `${d} 天 ${h} 小时` : h ? `${h} 小时 ${m} 分` : `${m} 分钟`;
}
