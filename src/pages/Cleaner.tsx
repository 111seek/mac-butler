import { useState } from "react";
import {
  Box, Button, Checkbox, Chip, Collapse, IconButton, MenuItem, Paper, Select, Stack, Tab, Table, TableBody, TableCell,
  TableHead, TableRow, Tabs, Tooltip, Typography,
} from "@mui/material";
import CleaningServicesRounded from "@mui/icons-material/CleaningServicesRounded";
import TravelExploreRounded from "@mui/icons-material/TravelExploreRounded";
import ExpandMoreRounded from "@mui/icons-material/ExpandMoreRounded";
import RefreshRounded from "@mui/icons-material/RefreshRounded";
import DeleteOutlineRounded from "@mui/icons-material/DeleteOutlineRounded";
import FolderOpenRounded from "@mui/icons-material/FolderOpenRounded";
import LockRounded from "@mui/icons-material/LockRounded";
import CachedRounded from "@mui/icons-material/CachedRounded";
import ArticleRounded from "@mui/icons-material/ArticleRounded";
import CodeRounded from "@mui/icons-material/CodeRounded";
import DownloadRounded from "@mui/icons-material/DownloadRounded";
import DeleteSweepRounded from "@mui/icons-material/DeleteSweepRounded";
import Inventory2Rounded from "@mui/icons-material/Inventory2Rounded";
import PhoneIphoneRounded from "@mui/icons-material/PhoneIphoneRounded";
import { api, errMsg, fmtBytes, fmtDate, JunkGroup, LargeFile } from "../api";
import { IconTile, PageHeader, ScanHero, Section } from "../ui/Glass";
import { useConfirm, useToast } from "../ui/feedback";

/** 垃圾清理 + 大文件查找。清理一律移到废纸篓，可恢复。 */
export default function Cleaner() {
  const [tab, setTab] = useState<"junk" | "large">("junk");
  return (
    <>
      <PageHeader
        title="垃圾清理"
        subtitle="所有清理都移到废纸篓，可以随时恢复"
        actions={
          <Tabs value={tab} onChange={(_, v) => setTab(v)}>
            <Tab value="junk" label="系统垃圾" />
            <Tab value="large" label="大文件" />
          </Tabs>
        }
      />
      {tab === "junk" ? <Junk /> : <Large />}
    </>
  );
}

const GROUP_ICON: Record<string, [React.ReactNode, string]> = {
  user_cache: [<CachedRounded />, "#3b6cff"],
  user_logs: [<ArticleRounded />, "#8b5cf6"],
  xcode_derived: [<CodeRounded />, "#0ea5e9"],
  npm_cache: [<CodeRounded />, "#e11d48"],
  ios_backup: [<PhoneIphoneRounded />, "#64748b"],
  downloads_installer: [<DownloadRounded />, "#10b981"],
  trash: [<DeleteSweepRounded />, "#ef4444"],
};
const groupIcon = (k: string) => GROUP_ICON[k] ?? [<Inventory2Rounded />, "#f59e0b"];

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
      setChecked(new Set(g.filter((x) => x.recommended && x.key !== "trash").flatMap((x) => x.items.map((i) => i.path))));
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
    if (!(await confirm({ title: `清理 ${checked.size} 个项目？`, message: `共 ${fmtBytes(selectedSize)}，将移到废纸篓，可以恢复。`, ok: "清理" }))) return;
    setBusy(true);
    try {
      const r = await api.cleanItems([...checked]);
      toast(
        `已清理 ${r.cleaned} 项，释放 ${fmtBytes(r.freed)}（已移到废纸篓）${r.errors.length ? `，${r.errors.length} 项失败（可能被占用）` : ""}`,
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

  if (!groups) {
    return (
      <ScanHero
        icon={<CleaningServicesRounded />}
        title="扫描可清理的垃圾"
        desc="扫描应用缓存、日志、开发工具缓存、下载中的安装包等可清理项目"
        busy={busy}
        onScan={scan}
      />
    );
  }

  const total = groups.reduce((a, g) => a + g.size, 0);
  const pct = total ? Math.min(100, (selectedSize / total) * 100) : 0;

  return (
    <>
      <Section>
        <Stack direction="row" spacing={3} sx={{ alignItems: "center" }}>
          <Box sx={{ flex: 1 }}>
            <Typography variant="body2" color="text.secondary">发现可清理</Typography>
            <Typography sx={{ fontSize: 34, fontWeight: 750, lineHeight: 1.15, fontVariantNumeric: "tabular-nums" }}>{fmtBytes(total)}</Typography>
            <Box sx={{ mt: 1.25, height: 8, borderRadius: 4, background: "var(--track)", overflow: "hidden" }}>
              <Box sx={{ height: "100%", width: `${pct}%`, borderRadius: 4, background: "linear-gradient(90deg,#6b94ff,#3b6cff)", transition: "width .4s ease" }} />
            </Box>
            <Typography variant="caption" color="text.secondary" sx={{ mt: 0.75, display: "block" }}>
              已选 <b>{fmtBytes(selectedSize)}</b>（{checked.size} 项）
            </Typography>
          </Box>
          <Stack spacing={1} sx={{ alignItems: "stretch" }}>
            <Button variant="contained" size="large" startIcon={<CleaningServicesRounded />} onClick={clean} disabled={busy || !checked.size}>
              清理所选
            </Button>
            <Button variant="outlined" color="inherit" size="small" startIcon={<RefreshRounded />} onClick={scan} disabled={busy}>重新扫描</Button>
          </Stack>
        </Stack>
      </Section>

      <Paper sx={{ mt: 2, overflow: "hidden" }}>
        {groups.map((g) => {
          const n = g.items.filter((i) => checked.has(i.path)).length;
          const all = g.items.length > 0 && n === g.items.length;
          const open = expanded === g.key && g.items.length > 0;
          const [icon, color] = groupIcon(g.key);
          return (
            <Box key={g.key} sx={{ borderBottom: "1px solid var(--line)", "&:last-child": { borderBottom: 0 } }}>
              <Stack
                direction="row"
                spacing={1.5}
                onClick={() => g.items.length && setExpanded(open ? null : g.key)}
                sx={{ alignItems: "center", px: 2, py: 1.5, cursor: g.items.length ? "pointer" : "default", "&:hover": { background: "var(--hover)" } }}
              >
                <Box sx={{ width: 34, display: "grid", placeItems: "center" }} onClick={(e) => e.stopPropagation()}>
                  {g.key !== "trash" && (
                    <Checkbox
                      checked={all}
                      indeterminate={n > 0 && !all}
                      disabled={!g.items.length}
                      onChange={(e) => toggleGroup(g, e.target.checked)}
                    />
                  )}
                </Box>
                <IconTile color={color} size={34}>{icon}</IconTile>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                    <Typography variant="subtitle1">{g.title}</Typography>
                    {!g.recommended && g.key !== "trash" && !g.needs_permission && <Chip size="small" color="warning" variant="outlined" label="需确认" />}
                  </Stack>
                  <Typography variant="caption" color="text.secondary" noWrap component="div">{g.description}</Typography>
                </Box>
                {g.needs_permission ? (
                  <Button size="small" variant="outlined" color="inherit" startIcon={<LockRounded />}
                    onClick={(e) => { e.stopPropagation(); api.openPrivacySettings("full_disk"); }}>
                    授权完全磁盘访问
                  </Button>
                ) : g.key === "trash" ? (
                  <Button size="small" variant="outlined" color="error" startIcon={<DeleteSweepRounded />}
                    onClick={(e) => { e.stopPropagation(); emptyTrash(); }}>
                    {fmtBytes(g.size)} · 清倒
                  </Button>
                ) : (
                  <Typography variant="subtitle1" sx={{ fontVariantNumeric: "tabular-nums" }}>{fmtBytes(g.size)}</Typography>
                )}
                <ExpandMoreRounded sx={{ color: "text.secondary", opacity: g.items.length ? 1 : 0, transform: open ? "rotate(180deg)" : "none", transition: "transform .2s" }} />
              </Stack>
              <Collapse in={open} unmountOnExit>
                <Box sx={{ pl: 9.5, pr: 2, pb: 1.25, maxHeight: 280, overflow: "auto" }}>
                  {g.items.map((i) => (
                    <Stack key={i.path} component="label" direction="row" spacing={1} sx={{ alignItems: "center", py: 0.25, cursor: "pointer", borderRadius: 2, "&:hover": { background: "var(--hover)" } }}>
                      <Checkbox checked={checked.has(i.path)} onChange={() => toggleItem(i.path)} />
                      <Typography variant="body2" noWrap sx={{ flex: 1 }} title={i.path}>{i.name}</Typography>
                      <Typography variant="body2" color="text.secondary" sx={{ pr: 1, fontVariantNumeric: "tabular-nums" }}>{fmtBytes(i.size)}</Typography>
                    </Stack>
                  ))}
                </Box>
              </Collapse>
            </Box>
          );
        })}
      </Paper>
    </>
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
