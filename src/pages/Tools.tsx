import { useState } from "react";
import {
  Box, Button, Checkbox, Chip, IconButton, InputAdornment, MenuItem, Paper, Select, Stack, Tab, Table, TableBody, TableCell,
  TableHead, TableRow, Tabs, TextField, Tooltip, Typography,
} from "@mui/material";
import AppsRounded from "@mui/icons-material/AppsRounded";
import ContentCopyRounded from "@mui/icons-material/ContentCopyRounded";
import LanguageRounded from "@mui/icons-material/LanguageRounded";
import SearchRounded from "@mui/icons-material/SearchRounded";
import RefreshRounded from "@mui/icons-material/RefreshRounded";
import FolderOpenRounded from "@mui/icons-material/FolderOpenRounded";
import DeleteOutlineRounded from "@mui/icons-material/DeleteOutlineRounded";
import CreateNewFolderRounded from "@mui/icons-material/CreateNewFolderRounded";
import DoneAllRounded from "@mui/icons-material/DoneAllRounded";
import CleaningServicesRounded from "@mui/icons-material/CleaningServicesRounded";
import { api, AppEntry, BrowserInfo, DupGroup, errMsg, fmtBytes, fmtDate, iconUrl, Residue } from "../api";
import { IconTile, PageHeader, ScanHero, Section } from "../ui/Glass";
import { useConfirm, useToast } from "../ui/feedback";

/** 卸载器 / 重复文件 / 浏览器缓存。所有删除都进废纸篓，可恢复。 */
export default function Tools() {
  const [tab, setTab] = useState<"apps" | "dups" | "browsers">("apps");
  return (
    <>
      <PageHeader
        title="卸载与查重"
        subtitle="所有删除都移到废纸篓，可以恢复"
        actions={
          <Tabs value={tab} onChange={(_, v) => setTab(v)}>
            <Tab value="apps" label="应用卸载" />
            <Tab value="dups" label="重复文件" />
            <Tab value="browsers" label="浏览器缓存" />
          </Tabs>
        }
      />
      {tab === "apps" ? <Apps /> : tab === "dups" ? <Dups /> : <Browsers />}
    </>
  );
}

const shortPath = (p: string) => p.replace(/^\/Users\/[^/]+\//, "~/");

function ResidueList({ app, residues }: { app: AppEntry; residues: Residue[] }) {
  const total = residues.reduce((a, r) => a + r.size, 0);
  return (
    <Stack spacing={1.5}>
      <Stack direction="row" spacing={1.5} sx={{ alignItems: "center", p: 1.25, borderRadius: 3, background: "var(--hover)" }}>
        <img src={iconUrl(app.path, 64)} width={40} height={40} alt="" />
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="subtitle1" noWrap>{app.name}</Typography>
          <Typography variant="caption" color="text.secondary">应用本体 {fmtBytes(app.size)} · 关联数据 {residues.length} 项（{fmtBytes(total)}）</Typography>
        </Box>
      </Stack>
      {residues.length > 0 && (
        <Box sx={{ maxHeight: 200, overflow: "auto", border: "1px solid var(--line)", borderRadius: 3, px: 1.5, py: 0.75 }}>
          {residues.map((r) => (
            <Stack key={r.path} direction="row" spacing={1} sx={{ alignItems: "center", py: 0.4 }}>
              <Chip size="small" variant="outlined" label={r.kind} sx={{ flexShrink: 0 }} />
              <Typography variant="caption" noWrap sx={{ flex: 1 }} title={r.path}>{shortPath(r.path)}</Typography>
              <Typography variant="caption" color="text.secondary">{fmtBytes(r.size)}</Typography>
            </Stack>
          ))}
        </Box>
      )}
      <Typography variant="caption" color="text.secondary">全部移到废纸篓，可从废纸篓恢复。</Typography>
    </Stack>
  );
}

function Apps() {
  const [apps, setApps] = useState<AppEntry[] | null>(null);
  const [busy, setBusy] = useState<string | boolean>(false);
  const [q, setQ] = useState("");
  const confirm = useConfirm();
  const toast = useToast();

  const scan = async () => {
    setBusy(true);
    try { setApps(await api.listApps()); } catch (e) { toast(errMsg(e), { severity: "error" }); }
    setBusy(false);
  };

  const uninstall = async (app: AppEntry) => {
    if (app.running && !(await confirm({ title: `「${app.name}」正在运行`, message: "建议先退出应用再卸载，否则可能残留正在写入的文件。仍要继续吗？", ok: "继续" }))) return;
    setBusy(app.path);
    try {
      const residues = await api.appResidues(app.bundle_id, app.name);
      const ok = await confirm({ title: `卸载「${app.name}」？`, message: <ResidueList app={app} residues={residues} />, ok: "卸载", danger: true });
      if (!ok) { setBusy(false); return; }
      const [n, freed] = await api.uninstallApp(app.path, residues.map((r) => r.path));
      toast(`已卸载「${app.name}」：${n} 项，释放 ${fmtBytes(freed)}（已移到废纸篓）`);
      await scan();
    } catch (e) { toast(errMsg(e), { severity: "error" }); }
    setBusy(false);
  };

  if (!apps) {
    return <ScanHero icon={<AppsRounded />} title="扫描已安装的应用" desc="扫描「应用程序」文件夹，卸载时可一并清理缓存、偏好设置、沙盒容器等残留数据" busy={!!busy} onScan={scan} />;
  }

  const ql = q.toLowerCase();
  const list = apps.filter((a) => !q || a.name.toLowerCase().includes(ql) || a.bundle_id.toLowerCase().includes(ql));
  const total = apps.reduce((a, x) => a + x.size, 0);
  return (
    <Section
      pad={false}
      title={`${apps.length} 个应用`}
      subtitle={`共 ${fmtBytes(total)}`}
      actions={
        <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
          <TextField
            size="small"
            placeholder="搜索名称或 Bundle ID"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            sx={{ width: 220 }}
            slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchRounded fontSize="small" /></InputAdornment> } }}
          />
          <Tooltip title="重新扫描"><IconButton onClick={scan} disabled={!!busy}><RefreshRounded fontSize="small" /></IconButton></Tooltip>
        </Stack>
      }
    >
      <Table size="small" sx={{ mt: 1.5 }}>
        <TableHead><TableRow><TableCell>应用</TableCell><TableCell>版本</TableCell><TableCell align="right">大小</TableCell><TableCell sx={{ width: 130 }} /></TableRow></TableHead>
        <TableBody>
          {list.map((a) => (
            <TableRow key={a.path} hover>
              <TableCell>
                <Stack direction="row" spacing={1.5} sx={{ alignItems: "center", minWidth: 0 }}>
                  <img src={iconUrl(a.path, 64)} width={32} height={32} draggable={false} alt="" />
                  <Box sx={{ minWidth: 0 }}>
                    <Stack direction="row" spacing={0.75} sx={{ alignItems: "center" }}>
                      <Typography variant="body2" noWrap sx={{ fontWeight: 600 }}>{a.name}</Typography>
                      {a.running && <Chip size="small" color="success" label="运行中" sx={{ height: 18, fontSize: 10.5 }} />}
                    </Stack>
                    <Typography variant="caption" color="text.secondary" noWrap component="div">{a.bundle_id || "无 Bundle ID"}</Typography>
                  </Box>
                </Stack>
              </TableCell>
              <TableCell sx={{ color: "text.secondary" }}>{a.version || "—"}</TableCell>
              <TableCell align="right" sx={{ fontWeight: 600, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{fmtBytes(a.size)}</TableCell>
              <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                <Tooltip title="在 Finder 中显示"><IconButton size="small" onClick={() => api.revealInFinder(a.path)}><FolderOpenRounded fontSize="small" /></IconButton></Tooltip>
                <Button size="small" variant="outlined" color="error" onClick={() => uninstall(a)} disabled={!!busy} sx={{ ml: 0.5 }}>
                  {busy === a.path ? "分析中…" : "卸载"}
                </Button>
              </TableCell>
            </TableRow>
          ))}
          {!list.length && <TableRow><TableCell colSpan={4} sx={{ color: "text.secondary", py: 4, textAlign: "center" }}>没有匹配的应用</TableCell></TableRow>}
        </TableBody>
      </Table>
    </Section>
  );
}

const ROOTS: [string, string][] = [
  ["Desktop", "桌面"],
  ["Downloads", "下载"],
  ["Documents", "文稿"],
  ["Pictures", "图片"],
  ["Movies", "影片"],
];
const MIN_SIZES: [number, string][] = [[100, "100 KB"], [1024, "1 MB"], [10 * 1024, "10 MB"], [100 * 1024, "100 MB"]];

function Dups() {
  const [root, setRoot] = useState("Downloads");
  const [minKb, setMinKb] = useState(1024);
  const [groups, setGroups] = useState<DupGroup[] | null>(null);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const confirm = useConfirm();
  const toast = useToast();

  const scan = async () => {
    setBusy(true);
    try {
      setGroups(await api.findDuplicates(root, minKb));
      setChecked(new Set());
    } catch (e) { toast(errMsg(e), { severity: "error" }); }
    setBusy(false);
  };

  const pick = async () => {
    const f = await api.pickFolder();
    if (f) { setRoot(f); setGroups(null); }
  };

  const toggle = (p: string) => {
    const s = new Set(checked);
    s.has(p) ? s.delete(p) : s.add(p);
    setChecked(s);
  };
  /** 每组保留第一份（最早的），其余全部选中 */
  const selectAllExtra = () => setChecked(new Set(groups?.flatMap((g) => g.files.slice(1).map((f) => f.path)) ?? []));

  const freed = groups?.flatMap((g) => g.files).filter((f) => checked.has(f.path)).reduce((a, f) => a + f.size, 0) ?? 0;
  const remove = async () => {
    if (!checked.size) return;
    const allGone = groups?.filter((g) => g.files.every((f) => checked.has(f.path))).length ?? 0;
    const warn = allGone ? `\n\n注意：有 ${allGone} 组的所有副本都被选中，这些文件将一份都不保留。` : "";
    if (!(await confirm({ title: `删除 ${checked.size} 个重复文件？`, message: `共 ${fmtBytes(freed)}，将移到废纸篓，可以恢复。${warn}`, ok: "删除", danger: true }))) return;
    setBusy(true);
    try {
      const [n, bytes] = await api.trashDuplicates([...checked]);
      toast(`已删除 ${n} 个文件，释放 ${fmtBytes(bytes)}`);
      await scan();
    } catch (e) { toast(errMsg(e), { severity: "error" }); }
    setBusy(false);
  };

  const wasted = groups?.reduce((a, g) => a + g.wasted, 0) ?? 0;
  const isPreset = ROOTS.some(([k]) => k === root);

  const controls = (
    <Stack direction="row" spacing={1.25} sx={{ alignItems: "center", flexWrap: "wrap", rowGap: 1 }}>
      <Typography variant="body2" color="text.secondary">扫描</Typography>
      <Select size="small" value={isPreset ? root : ""} displayEmpty
        onChange={(e) => { if (e.target.value) { setRoot(e.target.value as string); setGroups(null); } }}
        renderValue={(v) => (v ? ROOTS.find(([k]) => k === v)?.[1] : shortPath(root))}>
        {ROOTS.map(([k, label]) => <MenuItem key={k} value={k}>{label}</MenuItem>)}
      </Select>
      <Button size="small" variant="outlined" color="inherit" startIcon={<CreateNewFolderRounded />} onClick={pick}>选择文件夹…</Button>
      <Typography variant="body2" color="text.secondary" sx={{ pl: 1 }}>最小</Typography>
      <Select size="small" value={minKb} onChange={(e) => setMinKb(Number(e.target.value))}>
        {MIN_SIZES.map(([v, l]) => <MenuItem key={v} value={v}>{l}</MenuItem>)}
      </Select>
      <Box sx={{ flex: 1 }} />
      <Button size="small" variant="contained" startIcon={<SearchRounded />} onClick={scan} disabled={busy}>{busy ? "扫描中…" : "扫描"}</Button>
    </Stack>
  );

  return (
    <>
      <Section sx={{ mb: 2 }}>{controls}</Section>
      {!groups ? (
        <ScanHero icon={<ContentCopyRounded />} title="查找重复文件" desc="按内容比对，找出完全相同的文件；每组默认保留最早的一份。" busy={busy} onScan={scan} />
      ) : (
        <>
          <Paper className="glass-sheen" sx={{ px: 2.25, py: 1.5, mb: 2, position: "sticky", top: 8, zIndex: 2 }}>
            <Stack direction="row" spacing={2} sx={{ alignItems: "center" }}>
              <Box sx={{ flex: 1 }}>
                <Typography variant="subtitle1">{groups.length} 组重复 · 可释放 {fmtBytes(wasted)}</Typography>
                <Typography variant="caption" color="text.secondary">已选 {checked.size} 个（{fmtBytes(freed)}）</Typography>
              </Box>
              <Button size="small" variant="outlined" color="inherit" startIcon={<DoneAllRounded />} onClick={selectAllExtra} disabled={!groups.length}>全部选中多余</Button>
              <Button size="small" variant="contained" color="error" startIcon={<DeleteOutlineRounded />} onClick={remove} disabled={busy || !checked.size}>删除所选</Button>
            </Stack>
          </Paper>
          <Stack spacing={1.5}>
            {groups.map((g, gi) => (
              <Paper key={gi} sx={{ overflow: "hidden" }}>
                <Stack direction="row" spacing={1.5} sx={{ alignItems: "center", px: 2, py: 1.25, borderBottom: "1px solid var(--line)" }}>
                  <img src={iconUrl(g.files[0].path, 64)} width={30} height={30} alt="" />
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                      <Typography variant="subtitle1" noWrap>{g.files[0].name}</Typography>
                      <Chip size="small" label={`×${g.files.length}`} />
                    </Stack>
                    <Typography variant="caption" color="text.secondary">每个 {fmtBytes(g.size)}，可释放 {fmtBytes(g.wasted)}</Typography>
                  </Box>
                  <Button size="small" onClick={() => setChecked(new Set([...checked, ...g.files.slice(1).map((f) => f.path)]))}>选中多余</Button>
                </Stack>
                <Box sx={{ px: 1, py: 0.5 }}>
                  {g.files.map((f, i) => (
                    <Stack key={f.path} component="label" direction="row" spacing={1} sx={{ alignItems: "center", px: 1, borderRadius: 2, cursor: "pointer", "&:hover": { background: "var(--hover)" } }}>
                      <Checkbox checked={checked.has(f.path)} onChange={() => toggle(f.path)} />
                      <Typography variant="body2" noWrap sx={{ flex: 1 }} title={f.path}>{shortPath(f.path)}</Typography>
                      {i === 0 && <Chip size="small" color="primary" variant="outlined" label="建议保留" />}
                      <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: "nowrap", pr: 1 }}>{fmtDate(f.modified)}</Typography>
                      <Tooltip title="在 Finder 中显示">
                        <IconButton size="small" onClick={(e) => { e.preventDefault(); api.revealInFinder(f.path); }}><FolderOpenRounded fontSize="small" /></IconButton>
                      </Tooltip>
                    </Stack>
                  ))}
                </Box>
              </Paper>
            ))}
            {!groups.length && <Section><Typography color="text.secondary" sx={{ textAlign: "center", py: 3 }}>没有找到重复文件</Typography></Section>}
          </Stack>
        </>
      )}
    </>
  );
}

const BROWSER_COLOR: Record<string, string> = { chrome: "#4285f4", edge: "#0ea5e9", safari: "#1e90ff", firefox: "#ff7139", arc: "#f43f5e" };

function Browsers() {
  const [list, setList] = useState<BrowserInfo[] | null>(null);
  const [busy, setBusy] = useState<string | boolean>(false);
  const confirm = useConfirm();
  const toast = useToast();

  const scan = async () => {
    setBusy(true);
    try { setList(await api.scanBrowsers()); } catch (e) { toast(errMsg(e), { severity: "error" }); }
    setBusy(false);
  };

  const clean = async (b: BrowserInfo) => {
    if (!(await confirm({ title: `清理 ${b.name} 缓存？`, message: `约 ${fmtBytes(b.size)}，会移到废纸篓。登录状态和书签不受影响。`, ok: "清理" }))) return;
    setBusy(b.key);
    try {
      const freed = await api.cleanBrowserCache(b.key);
      toast(`${b.name}：已清理 ${fmtBytes(freed)}`);
      await scan();
    } catch (e) { toast(errMsg(e), { severity: "error" }); }
    setBusy(false);
  };

  if (!list) {
    return <ScanHero icon={<LanguageRounded />} title="扫描浏览器缓存" desc="扫描 Chrome、Edge、Safari、Firefox、Arc 的缓存目录；浏览器运行中时需先退出" busy={!!busy} onScan={scan} />;
  }

  const total = list.reduce((a, b) => a + b.size, 0);
  return (
    <>
      <Stack direction="row" sx={{ alignItems: "center", mb: 1.5 }}>
        <Typography variant="h2" sx={{ flex: 1 }}>发现 {fmtBytes(total)} 浏览器缓存</Typography>
        <Button size="small" variant="outlined" color="inherit" startIcon={<RefreshRounded />} onClick={scan} disabled={!!busy}>重新扫描</Button>
      </Stack>
      <Box sx={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: 2 }}>
        {list.map((b) => (
          <Section key={b.key}>
            <Stack direction="row" spacing={1.25} sx={{ alignItems: "center" }}>
              <IconTile color={BROWSER_COLOR[b.key] ?? "#64748b"} size={36}><LanguageRounded /></IconTile>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="subtitle1" noWrap>{b.name}</Typography>
                <Typography variant="caption" color="text.secondary" title={b.paths.join("\n")}>{b.paths.length} 个缓存目录</Typography>
              </Box>
              {b.running && <Chip size="small" color="warning" label="运行中" />}
            </Stack>
            <Typography sx={{ fontSize: 26, fontWeight: 750, mt: 1.5, fontVariantNumeric: "tabular-nums" }}>{fmtBytes(b.size)}</Typography>
            <Tooltip title={b.running ? "请先退出浏览器" : ""}>
              <span>
                <Button fullWidth sx={{ mt: 1.5 }} variant="outlined" color="inherit" startIcon={<CleaningServicesRounded />}
                  onClick={() => clean(b)} disabled={!!busy || b.running || !b.size}>
                  {busy === b.key ? "清理中…" : "清理缓存"}
                </Button>
              </span>
            </Tooltip>
          </Section>
        ))}
        {!list.length && <Section><Typography color="text.secondary">没有发现可清理的浏览器缓存</Typography></Section>}
      </Box>
    </>
  );
}
