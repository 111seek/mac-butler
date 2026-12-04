import { useState } from "react";
import { Box, Button, LinearProgress, Stack, ToggleButton, ToggleButtonGroup, Typography } from "@mui/material";
import { api, errMsg, fmtBytes, type StorageNode, type StorageProgress, type StorageResult } from "../api";
import { useSystemLoad } from "../ui/SystemLoad";

const colors = ["#a46a52", "#864e49", "#986745", "#8c6954", "#79535c", "#705449"];
type Tile = { item: StorageNode; x: number; y: number; w: number; h: number };

function tiles(items: StorageNode[], x = 0, y = 0, w = 100, h = 100): Tile[] {
  if (items.length < 2) return items.map((item) => ({ item, x, y, w, h }));
  const total = items.reduce((a, b) => a + b.size, 0);
  let i = 1, sum = items[0].size;
  while (i < items.length - 1 && sum + items[i].size / 2 < total / 2) sum += items[i++].size;
  const ratio = sum / total;
  return w >= h * 0.8
    ? [...tiles(items.slice(0, i), x, y, w * ratio, h), ...tiles(items.slice(i), x + w * ratio, y, w * (1 - ratio), h)]
    : [...tiles(items.slice(0, i), x, y, w, h * ratio), ...tiles(items.slice(i), x, y + h * ratio, w, h * (1 - ratio))];
}

export default function StorageMap() {
  const { overview } = useSystemLoad();
  const disk = overview?.disks.find((d) => d.mount === "/");
  const [data, setData] = useState<StorageResult | null>(null);
  const [path, setPath] = useState<StorageNode[]>([]);
  const [selected, setSelected] = useState<StorageNode | null>(null);
  const [mode, setMode] = useState<"map" | "list">("map");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<StorageProgress | null>(null);
  const [error, setError] = useState("");
  const node = path.at(-1) ?? data?.root;
  const items = [...(node?.children ?? [])].sort((a, b) => b.size - a.size);
  const used = disk?.total ? Math.min(100, Math.max(0, (1 - disk.available / disk.total) * 100)) : 0;

  async function scan() {
    setBusy(true); setError(""); setProgress(null);
    try { setData(await api.scanStorageMap(setProgress)); setPath([]); setSelected(null); }
    catch (e) { setError(errMsg(e)); }
    finally { setBusy(false); }
  }

  function select(item: StorageNode) {
    if (item.children.length) { setPath((p) => [...p, item]); setSelected(null); }
    else setSelected(item);
  }

  return <Box className="storage-map">
    <Stack direction="row" sx={{ flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 1 }}>
      <Box><Typography variant="caption" color="text.secondary">启动磁盘</Typography><Typography variant="h2">{disk?.name || "启动盘数据卷"}</Typography></Box>
      <ToggleButtonGroup exclusive value={mode} size="small" aria-label="磁盘空间视图" onChange={(_, v) => v && setMode(v)}>
        <ToggleButton value="map">气泡地图</ToggleButton><ToggleButton value="list">用量列表</ToggleButton>
      </ToggleButtonGroup>
    </Stack>
    {disk && <><LinearProgress aria-label="磁盘已用容量" variant="determinate" value={used} sx={{ mt: 1, mb: 0.5 }} /><Typography variant="caption" color="text.secondary">系统容量：已用 {fmtBytes(Math.max(0, disk.total - disk.available))} · 可用 {fmtBytes(disk.available)} · 总计 {fmtBytes(disk.total)}</Typography></>}
    <Stack direction="row" sx={{ alignItems: "center", gap: 0.5, mt: 1, mb: 0.7 }}>
      <Typography noWrap variant="caption" color="text.secondary" sx={{ flex: 1 }} title={path.map((p) => p.name).join(" / ")}>{["空间分布", ...path.map((p) => p.name)].join(" / ")}</Typography>
      {path.length > 0 && <Button size="small" onClick={() => { setPath(path.slice(0, -1)); setSelected(null); }}>返回上级</Button>}
      <Button size="small" variant="outlined" onClick={scan} disabled={busy}>{busy ? "统计中…" : data ? "重新统计" : "统计磁盘"}</Button>
    </Stack>
    {busy && <><LinearProgress aria-label="正在统计磁盘目录" /><Typography role="status" variant="caption" color="text.secondary">
      {progress ? `已遍历 ${progress.visited.toLocaleString("zh-CN")} 个条目，已统计 ${fmtBytes(progress.bytes)}。` : "正在遍历启动盘数据卷，文件较多时需要一些时间。"}
      {data && " 下方显示上一次统计结果。"}
    </Typography></>}
    {error && <Typography variant="body2" color="error">{error}</Typography>}
    {!node && <Box className="storage-empty"><Typography variant="body2">{busy ? "正在统计可访问目录…" : "用空间地图查找占用较大的目录"}</Typography><Typography variant="caption" color="text.secondary">点击「统计磁盘」开始只读扫描</Typography></Box>}
    {node && !items.length && <Box className="storage-empty">暂无可显示的目录</Box>}
    {items.length > 0 && (mode === "map" ? <Box className="storage-tiles">
      {tiles(items).map(({ item, x, y, w, h }, i) => <button key={i} className="storage-tile" aria-pressed={selected === item} aria-label={`${item.name} ${fmtBytes(item.size)}`} title={`${item.name} · ${fmtBytes(item.size)}`} onClick={() => select(item)}
        style={{ left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${h}%`, backgroundColor: colors[i % colors.length] }}>
        {w >= 12 && h >= 10 && <><strong>{item.name}</strong><small>{fmtBytes(item.size)}</small></>}
      </button>)}
    </Box> : <Box className="storage-flow">
      {items.map((item, i) => <button key={i} aria-pressed={selected === item} onClick={() => select(item)} style={{ "--share": `${item.size / items[0].size * 100}%` } as React.CSSProperties}><span>{item.name}{item.children.length ? " ›" : ""}</span><b>{fmtBytes(item.size)}</b></button>)}
    </Box>)}
    {data && <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.9 }}>
      {selected ? `${selected.name} · ${fmtBytes(selected.size)}。` : node ? `已统计目录 ${fmtBytes(node.size)}。` : ""}
      {` 共遍历 ${data.visited.toLocaleString("zh-CN")} 个条目。`}
      {data.denied > 0 && ` ${data.denied.toLocaleString("zh-CN")} 处访问被拒绝。`}
      {data.errors > 0 && ` ${data.errors.toLocaleString("zh-CN")} 处因文件变动或读取错误未统计。`}
      {" 地图为数据卷目录估算，不含系统卷和 APFS 快照，不等于可清理量。"}
    </Typography>}
  </Box>;
}
