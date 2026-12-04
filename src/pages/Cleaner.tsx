import { useState } from "react";
import {
  Box, Button, Checkbox, Collapse, IconButton, MenuItem, Paper, Select, Stack, Tab, Table, TableBody, TableCell,
  TableHead, TableRow, Tabs, Tooltip, Typography,
} from "@mui/material";
import CleaningServicesRounded from "@mui/icons-material/CleaningServicesRounded";
import TravelExploreRounded from "@mui/icons-material/TravelExploreRounded";
import ExpandMoreRounded from "@mui/icons-material/ExpandMoreRounded";
import RefreshRounded from "@mui/icons-material/RefreshRounded";
import DeleteOutlineRounded from "@mui/icons-material/DeleteOutlineRounded";
import FolderOpenRounded from "@mui/icons-material/FolderOpenRounded";
import LockRounded from "@mui/icons-material/LockRounded";
import DeleteSweepRounded from "@mui/icons-material/DeleteSweepRounded";
import { api, errMsg, fmtBytes, fmtDate, JunkGroup, LargeFile } from "../api";
import { PageHeader, ScanHero, Section } from "../ui/Glass";
import { useConfirm, useToast } from "../ui/feedback";
import StorageMap from "./StorageMap";

/** 垃圾清理 + 大文件查找。清理一律移到废纸篓，可恢复。 */
export default function Cleaner({ initialTab = "junk" }: { initialTab?: "junk" | "large" }) {
  const [tab, setTab] = useState<"junk" | "large">(initialTab);
  return (
    <>
      <PageHeader
        title="垃圾清理"
        subtitle="查看启动盘空间分布，从可清理清单中选择要移到废纸篓的项目"
        actions={
          <Tabs value={tab} onChange={(_, v) => setTab(v)}>
            <Tab value="junk" label="系统垃圾" />
            <Tab value="large" label="大文件" />
          </Tabs>
        }
      />
      {tab === "junk" ? <Paper className="clean-space"><Box className="clean-space-grid"><Junk /><StorageMap /></Box></Paper> : <Large />}
    </>
  );
}

const suggested = (groups: JunkGroup[]) => new Set(groups.filter((g) => g.recommended && g.key !== "trash").flatMap((g) => g.items.map((i) => i.path)));

function Junk() {
  const [groups, setGroups] = useState<JunkGroup[] | null>(null);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [expanded, setExpanded] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const confirm = useConfirm();
  const toast = useToast();

  const scan = async () => {
    setBusy(true);
    try {
      const g = await api.scanJunk();
      setGroups(g);
      setChecked(suggested(g));
    } catch (e) { toast(errMsg(e), { severity: "error" }); }
    setBusy(false);
  };

  const toggleGroup = (g: JunkGroup, on: boolean) => {
    const s = new Set(checked);
    g.items.forEach((i) => (on ? s.add(i.path) : s.delete(i.path)));
    setChecked(s);
  };
  const toggleItem = (p: string) => {
    const s = new Set(checked);
    s.has(p) ? s.delete(p) : s.add(p);
    setChecked(s);
  };

  const selectedSize = groups?.flatMap((g) => g.items).filter((i) => checked.has(i.path)).reduce((a, i) => a + i.size, 0) ?? 0;

  const clean = async () => {
    if (!checked.size) return;
    const summary = groups?.map((g) => ({ title: g.title, items: g.items.filter((i) => checked.has(i.path)) })).filter((g) => g.items.length) ?? [];
    if (!(await confirm({ title: `将 ${checked.size} 个项目移到废纸篓？`, message: <Stack spacing={0.7}>
      <Typography variant="body2">共 {fmtBytes(selectedSize)}，在清倒废纸篓之前可以恢复。</Typography>
      {summary.map((g) => <Typography variant="body2" key={g.title} color="text.secondary">{g.title} · {g.items.length} 项 · {fmtBytes(g.items.reduce((sum, i) => sum + i.size, 0))}</Typography>)}
    </Stack>, ok: "移到废纸篓" }))) return;
    setBusy(true);
    try {
      const r = await api.cleanItems([...checked]);
      toast(
        `已移到废纸篓 ${r.cleaned} 项（${fmtBytes(r.freed)}）${r.errors.length ? `，${r.errors.length} 项失败` : ""}`,
        { severity: r.errors.length ? "warning" : "success" },
      );
      await scan();
    } catch (e) { toast(errMsg(e), { severity: "error" }); }
    setBusy(false);
  };

  const emptyTrash = async () => {
    if (!(await confirm({ title: "清倒废纸篓？", message: "清倒后文件将无法恢复。", ok: "清倒", danger: true }))) return;
    try { await api.emptyTrash(); toast("废纸篓已清空"); scan(); } catch (e) { toast(errMsg(e), { severity: "error" }); }
  };

  return (
    <Box sx={{ minWidth: 0 }}>
      <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", gap: 0.5, mb: 1 }}>
        <Typography variant="h2">可清理项目</Typography>
        <Button variant="outlined" size="small" startIcon={<RefreshRounded />} onClick={scan} disabled={busy}>{busy ? "扫描中…" : groups ? "重新扫描" : "扫描项目"}</Button>
      </Stack>
      {!groups && <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>扫描可重建的缓存、日志及待检查的安装包。</Typography>}
      <Box sx={{ overflow: "hidden" }}>
        {groups?.map((g) => {
          const n = g.items.filter((i) => checked.has(i.path)).length;
          const all = g.items.length > 0 && n === g.items.length;
          const open = expanded === g.key && g.items.length > 0;
          return (
            <Box key={g.key} sx={{ borderBottom: "1px solid var(--line)", "&:last-child": { borderBottom: 0 } }}>
              <Stack
                direction="row"
                spacing={0.5}
                sx={{ alignItems: "center", py: 0.75 }}
              >
                <Box sx={{ width: 34, display: "grid", placeItems: "center" }} onClick={(e) => e.stopPropagation()}>
                  {g.key !== "trash" && (
                    <Checkbox
                      checked={all}
                      indeterminate={n > 0 && !all}
                      disabled={busy || !g.items.length}
                      slotProps={{ input: { "aria-label": `选择${g.title}` } }}
                      onChange={(e) => toggleGroup(g, e.target.checked)}
                    />
                  )}
                </Box>
                 <Box sx={{ flex: 1, minWidth: 0 }}>
                   <Box component="button" disabled={!g.items.length} aria-expanded={g.items.length ? open : undefined} onClick={() => setExpanded(open ? null : g.key)} sx={{ display: "flex", alignItems: "center", gap: 0.4, textAlign: "left", border: 0, color: "text.primary", background: "transparent", p: 0 }}>
                     <Typography variant="body2">{g.title}</Typography>
                     {!!g.items.length && <ExpandMoreRounded sx={{ fontSize: 15, transform: open ? "rotate(180deg)" : "none" }} />}
                   </Box>
                  <Typography variant="caption" color="text.secondary" noWrap component="div">{g.description}</Typography>
                </Box>
                {g.needs_permission ? (
                  <Button size="small" variant="outlined" color="inherit" startIcon={<LockRounded />}
                    onClick={(e) => { e.stopPropagation(); api.openPrivacySettings("full_disk"); }}>
                     授权
                  </Button>
                ) : g.key === "trash" ? (
                  <Button size="small" variant="outlined" color="error" startIcon={<DeleteSweepRounded />}
                    onClick={(e) => { e.stopPropagation(); emptyTrash(); }}>
                     清倒
                  </Button>
                ) : (
                   <Typography variant="caption" sx={{ whiteSpace: "nowrap" }}>{fmtBytes(g.size)}</Typography>
                )}
              </Stack>
              <Collapse in={open} unmountOnExit>
                 <Box sx={{ pl: 1, pb: 0.75, maxHeight: 175, overflow: "auto" }}>
                  {g.items.map((i) => (
                    <Stack key={i.path} component="label" direction="row" spacing={1} sx={{ alignItems: "center", py: 0.25, cursor: "pointer", borderRadius: 2, "&:hover": { background: "var(--hover)" } }}>
                       <Checkbox disabled={busy} checked={checked.has(i.path)} onChange={() => toggleItem(i.path)} />
                      <Typography variant="body2" noWrap sx={{ flex: 1 }} title={i.path}>{i.name}</Typography>
                      <Typography variant="body2" color="text.secondary" sx={{ pr: 1, fontVariantNumeric: "tabular-nums" }}>{fmtBytes(i.size)}</Typography>
                    </Stack>
                  ))}
                </Box>
              </Collapse>
            </Box>
          );
        })}
      </Box>
      <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1 }}>已选 {checked.size} 项 · {fmtBytes(selectedSize)}</Typography>
      <Stack direction="row" useFlexGap spacing={0.6} sx={{ mt: 0.65, flexWrap: "wrap" }}>
        <Button size="small" color="inherit" disabled={busy || !groups} onClick={() => groups && setChecked(suggested(groups))}>重置勾选</Button>
        <Button size="small" variant="contained" startIcon={<CleaningServicesRounded />} onClick={clean} disabled={busy || !checked.size}>复核并清理</Button>
      </Stack>
    </Box>
  );
}

const SIZES = [100, 500, 1024, 4096];

function Large() {
  const [files, setFiles] = useState<LargeFile[] | null>(null);
  const [minMb, setMinMb] = useState(500);
  const [busy, setBusy] = useState(false);
  const confirm = useConfirm();
  const toast = useToast();

  const scan = async () => {
    setBusy(true);
    try { setFiles(await api.scanLargeFiles(minMb, 100)); } catch (e) { toast(errMsg(e), { severity: "error" }); }
    setBusy(false);
  };
  const remove = async (f: LargeFile) => {
    if (!(await confirm({ title: `将「${f.name}」移到废纸篓？`, message: `大小 ${fmtBytes(f.size)}，可以在废纸篓中恢复。`, ok: "移到废纸篓", danger: true }))) return;
    try { await api.trashUserFile(f.path); setFiles(files!.filter((x) => x.path !== f.path)); toast(`已移到废纸篓：${f.name}`); }
    catch (e) { toast(errMsg(e), { severity: "error" }); }
  };

  const controls = (
    <Stack direction="row" spacing={1.25} sx={{ alignItems: "center", flexWrap: "wrap" }}>
      <Typography variant="body2" color="text.secondary">查找大于</Typography>
      <Select size="small" value={minMb} onChange={(e) => setMinMb(Number(e.target.value))}>
        {SIZES.map((v) => <MenuItem key={v} value={v}>{v >= 1024 ? `${v / 1024} GB` : `${v} MB`}</MenuItem>)}
      </Select>
      <Typography variant="body2" color="text.secondary">的文件（跳过 ~/Library 与隐藏目录）</Typography>
    </Stack>
  );

  if (!files) {
    return (
      <>
        <Section sx={{ mb: 2 }}>{controls}</Section>
        <ScanHero icon={<TravelExploreRounded />} title="找出占空间的大文件" desc="在用户目录中按大小查找文件，删除前会再次确认，并移到废纸篓。" busy={busy} onScan={scan} />
      </>
    );
  }

  const total = files.reduce((a, f) => a + f.size, 0);
  return (
    <Section
      pad={false}
      title={`${files.length} 个大文件 · ${fmtBytes(total)}`}
      actions={
        <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
          <Select size="small" value={minMb} onChange={(e) => setMinMb(Number(e.target.value))}>
            {SIZES.map((v) => <MenuItem key={v} value={v}>≥ {v >= 1024 ? `${v / 1024} GB` : `${v} MB`}</MenuItem>)}
          </Select>
          <Button variant="contained" size="small" startIcon={<RefreshRounded />} onClick={scan} disabled={busy}>{busy ? "扫描中…" : "扫描"}</Button>
        </Stack>
      }
    >
      <Table size="small" sx={{ mt: 1.5 }}>
        <TableHead><TableRow><TableCell>文件</TableCell><TableCell align="right">大小</TableCell><TableCell>修改时间</TableCell><TableCell sx={{ width: 90 }} /></TableRow></TableHead>
        <TableBody>
          {files.map((f) => (
            <TableRow key={f.path} hover>
              <TableCell sx={{ maxWidth: 420 }}>
                <Typography variant="body2" noWrap sx={{ fontWeight: 600 }}>{f.name}</Typography>
                <Typography variant="caption" color="text.secondary" noWrap component="div" title={f.path}>{f.path}</Typography>
              </TableCell>
              <TableCell align="right" sx={{ fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>{fmtBytes(f.size)}</TableCell>
              <TableCell sx={{ color: "text.secondary" }}>{fmtDate(f.modified)}</TableCell>
              <TableCell padding="none" sx={{ whiteSpace: "nowrap" }}>
                <Tooltip title="在 Finder 中显示"><IconButton size="small" onClick={() => api.revealInFinder(f.path)}><FolderOpenRounded fontSize="small" /></IconButton></Tooltip>
                <Tooltip title="移到废纸篓"><IconButton size="small" onClick={() => remove(f)} sx={{ "&:hover": { color: "error.main" } }}><DeleteOutlineRounded fontSize="small" /></IconButton></Tooltip>
              </TableCell>
            </TableRow>
          ))}
          {!files.length && <TableRow><TableCell colSpan={4} sx={{ color: "text.secondary", py: 4, textAlign: "center" }}>没有找到符合条件的大文件</TableCell></TableRow>}
        </TableBody>
      </Table>
    </Section>
  );
}
