import { useEffect, useState, type ReactNode } from "react";
import { listen } from "@tauri-apps/api/event";
import {
  Box, Button, ButtonBase, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, IconButton,
  Paper, Stack, Switch, ToggleButton, ToggleButtonGroup, Tooltip, Typography,
} from "@mui/material";
import GridViewRounded from "@mui/icons-material/GridViewRounded";
import StorageRounded from "@mui/icons-material/StorageRounded";
import FolderSpecialRounded from "@mui/icons-material/FolderSpecialRounded";
import MoveToInboxRounded from "@mui/icons-material/MoveToInboxRounded";
import AutoAwesomeRounded from "@mui/icons-material/AutoAwesomeRounded";
import RocketLaunchRounded from "@mui/icons-material/RocketLaunchRounded";
import ImageRounded from "@mui/icons-material/ImageRounded";
import UndoRounded from "@mui/icons-material/UndoRounded";
import DeleteOutlineRounded from "@mui/icons-material/DeleteOutlineRounded";
import SpeedRounded from "@mui/icons-material/SpeedRounded";
import LeaderboardRounded from "@mui/icons-material/LeaderboardRounded";
import ArrowForwardRounded from "@mui/icons-material/ArrowForwardRounded";
import VisibilityRounded from "@mui/icons-material/VisibilityRounded";
import VisibilityOffRounded from "@mui/icons-material/VisibilityOffRounded";
import {
  api, CItem, Collection, CollectionKind, errMsg, fmtBytes, fmtDate, KIND_LABEL, MoveOp, Prefs, SweepItem, Widget, WidgetKind, WidgetSize,
} from "../api";
import { Fold, IconTile, PageHeader, Row, Section } from "../ui/Glass";
import { useConfirm, useToast } from "../ui/feedback";

const CREATE: [CollectionKind, ReactNode, string, string, string][] = [
  ["collection", <GridViewRounded />, "集合", "收纳桌面文件", "#3b6cff"],
  ["disk", <StorageRounded />, "硬盘面板", "磁盘容量与入口", "#f59e0b"],
  ["folder", <FolderSpecialRounded />, "文件夹合集", "映射任意文件夹", "#10b981"],
  ["dropbox", <MoveToInboxRounded />, "拖拽释放框", "临时中转文件", "#a855f7"],
];
const WIDGETS: [WidgetKind, ReactNode, string, string, string][] = [
  ["overview", <SpeedRounded />, "系统概览", "CPU / 内存 / 磁盘", "#0ea5e9"],
  ["memory", <LeaderboardRounded />, "内存排行", "占用最高的应用", "#ec4899"],
];

/** 主窗口里的「桌面集合」管理页：集合本身显示在 Mac 桌面上，这里负责自定义。 */
export default function Collections({ focusId }: { focusId: string | null }) {
  const [cols, setCols] = useState<Collection[]>([]);
  const [prefs, setPrefs] = useState<Prefs | null>(null);
  const [unassigned, setUnassigned] = useState<CItem[]>([]);
  const [moves, setMoves] = useState<MoveOp[]>([]);
  const [cache, setCache] = useState(0);
  const [widgets, setWidgets] = useState<Widget[]>([]);
  const [preview, setPreview] = useState<SweepItem[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  const confirm = useConfirm();
  const toast = useToast();
  const fail = (e: unknown) => toast(errMsg(e), { severity: "error" });

  const load = async () => {
    try {
      const [c, p, u, m, sz, wg] = await Promise.all([
        api.listCollections(), api.getPrefs(), api.unassignedItems(), api.recentMoves(), api.cacheSize(), api.listWidgets(),
      ]);
      setCols(c); setPrefs(p); setUnassigned(u); setMoves(m); setCache(sz); setWidgets(wg);
    } catch (e) { fail(e); }
  };

  useEffect(() => {
    load();
    const uns = [listen("collections-changed", load), listen("desktop-changed", load), listen("widgets-changed", load)];
    return () => uns.forEach((u) => u.then((f) => f()));
  }, []);

  useEffect(() => {
    if (!focusId) return;
    localStorage.setItem("mb.showCols", "1");
    const el = document.getElementById(`col-card-${focusId}`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
    setFlash(focusId);
    const t = setTimeout(() => setFlash(null), 1600);
    return () => clearTimeout(t);
  }, [focusId, cols.length]);

  const create = async (kind: CollectionKind) => {
    try {
      let folder: string | undefined;
      if (kind === "folder") {
        const f = await api.pickFolder();
        if (!f) return;
        folder = f;
      }
      const c = await api.createCollection(kind, folder);
      toast(`已在桌面上创建「${c.name}」，可直接拖动到想要的位置`);
    } catch (e) { fail(e); }
  };

  const patch = (p: Partial<Collection> & { id: string }) => {
    setCols((cs) => cs.map((c) => (c.id === p.id ? { ...c, ...p } : c)));
    api.updateCollection(p).catch(fail);
  };

  const remove = async (c: Collection) => {
    if (!(await confirm({ title: `删除集合「${c.name}」？`, message: "只删除这个集合，其中的文件不会被删除，会全部移回桌面。", ok: "删除", danger: true }))) return;
    try { await api.deleteCollection(c.id); toast(`已删除集合「${c.name}」`); } catch (e) { fail(e); }
  };

  const toggleAutoMove = async () => {
    if (!prefs) return;
    if (prefs.auto_move) { await api.setAutoMove(false); toast("自动归类已关闭", { severity: "info" }); load(); return; }
    setBusy(true);
    try { setPreview(await api.sweepPreview()); } catch (e) { fail(e); }
    setBusy(false);
  };

  const runPreview = async () => {
    if (!preview) return;
    setBusy(true);
    try {
      if (preview.length) await api.runSweep();
      await api.setAutoMove(true);
      toast(preview.length ? `已整理 ${preview.length} 个文件，自动归类已开启` : "自动归类已开启");
      setPreview(null);
      load();
    } catch (e) { fail(e); }
    setBusy(false);
  };

  const undo = async (m: MoveOp) => {
    try { await api.undoMove(m.id); toast(`已撤销：${m.name} 已移回原处`); load(); } catch (e) { fail(e); }
  };

  return (
    <>
      <PageHeader
        title="桌面集合"
        subtitle={<>集合直接悬浮在 Mac 桌面上（桌面图标之上、所有窗口之下）。在集合上<b>右键</b>可重命名、换颜色、调整透明度和图标大小；拖动标题栏移动，拖动边缘调整大小。</>}
      />

      <Box sx={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 1.5 }}>
        {CREATE.map(([k, icon, title, sub, color]) => (
          <CreateCard key={k} icon={icon} title={title} sub={sub} color={color} onClick={() => create(k)} />
        ))}
      </Box>

      {prefs && (
        <Paper sx={{ mt: 2, overflow: "hidden" }}>
          <Row actions={<Switch checked={prefs.auto_move} disabled={busy} onChange={toggleAutoMove} />}>
            <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
              <IconTile color="#8b5cf6" size={32}><AutoAwesomeRounded /></IconTile>
              <Box>
                <Typography variant="subtitle1">自动归类</Typography>
                <Typography variant="caption" color="text.secondary">桌面新文件按规则移入集合；开启前先预演一次</Typography>
              </Box>
            </Stack>
          </Row>
          <Row actions={<Switch checked={prefs.autostart} onChange={async () => { try { await api.setPrefs({ autostart: !prefs.autostart }); load(); } catch (e) { fail(e); } }} />}>
            <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
              <IconTile color="#10b981" size={32}><RocketLaunchRounded /></IconTile>
              <Box>
                <Typography variant="subtitle1">登录时自动启动</Typography>
                <Typography variant="caption" color="text.secondary">通过 LaunchAgent 在登录后自动打开，桌面集合随时可用</Typography>
              </Box>
            </Stack>
          </Row>
          <Row
            actions={
              <>
                <Typography variant="body2" color="text.secondary" sx={{ fontVariantNumeric: "tabular-nums" }}>{fmtBytes(cache)}</Typography>
                <Button size="small" variant="outlined" color="inherit"
                  onClick={async () => { await api.pruneIconCache(); setCache(await api.cacheSize()); toast("图标缓存已清理"); }}>清理</Button>
              </>
            }
          >
            <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
              <IconTile color="#64748b" size={32}><ImageRounded /></IconTile>
              <Box>
                <Typography variant="subtitle1">图标缓存</Typography>
                <Typography variant="caption" color="text.secondary">桌面文件图标与拖拽预览，超过 14 天未使用会自动清理</Typography>
              </Box>
            </Stack>
          </Row>
        </Paper>
      )}

      <Dialog open={!!preview} onClose={() => !busy && setPreview(null)} maxWidth="sm" fullWidth>
        <DialogTitle>自动归类预演</DialogTitle>
        <DialogContent>
          {preview?.length ? (
            <>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
                以下 {preview.length} 个桌面文件会被移到对应集合（桌面不再保留），可随时在「最近移动」中撤销。
              </Typography>
              <Box sx={{ maxHeight: "42vh", overflow: "auto", border: "1px solid var(--line)", borderRadius: 3, px: 1.5, py: 0.75 }}>
                {preview.slice(0, 100).map((i) => (
                  <Stack key={i.path} direction="row" spacing={1} sx={{ alignItems: "center", py: 0.5 }}>
                    <Typography variant="body2" noWrap sx={{ flex: 1 }} title={i.path}>{i.name}</Typography>
                    <ArrowForwardRounded sx={{ fontSize: 14, color: "text.secondary" }} />
                    <Chip size="small" variant="outlined" label={i.target} />
                  </Stack>
                ))}
                {preview.length > 100 && <Typography variant="caption" color="text.secondary">… 另有 {preview.length - 100} 个文件</Typography>}
              </Box>
            </>
          ) : (
            <Typography variant="body2" color="text.secondary">桌面目前没有需要归类的文件。开启后，新出现在桌面的文件会自动移入对应集合。</Typography>
          )}
        </DialogContent>
        <DialogActions>
          <Button variant="outlined" color="inherit" onClick={() => setPreview(null)} disabled={busy}>取消</Button>
          <Button variant="contained" onClick={runPreview} disabled={busy}>{preview?.length ? "开始整理并开启" : "仅开启"}</Button>
        </DialogActions>
      </Dialog>

      {moves.length > 0 && (
        <Fold
          title={`最近移动（${moves.length}）`}
          storageKey="mb.showMoves"
          defaultOpen={false}
          actions={<Button size="small" color="inherit" onClick={async () => { await api.clearMoveHistory(); load(); }}>清除记录</Button>}
        >
          <Paper sx={{ overflow: "hidden" }}>
            {moves.slice(0, 8).map((m) => (
              <Row key={m.id} actions={<Button size="small" variant="outlined" color="inherit" startIcon={<UndoRounded />} onClick={() => undo(m)}>撤销</Button>}>
                <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                  <Typography variant="subtitle2" noWrap>{m.name}</Typography>
                  <Chip size="small" variant="outlined" label={m.reason} />
                </Stack>
                <Typography variant="caption" color="text.secondary" noWrap component="div" title={m.to}>
                  {fmtDate(m.time)} · {m.to.replace(/^\/Users\/[^/]+\//, "~/")}
                </Typography>
              </Row>
            ))}
          </Paper>
          <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1, px: 1 }}>撤销会把文件移回移动前的位置；清除记录不影响文件本身。</Typography>
        </Fold>
      )}

      <Fold title={`我的集合（${cols.length}）`} storageKey="mb.showCols">
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
          放进集合的文件实际存放在「桌面集合」文件夹里，桌面上不再保留。外观、颜色、锁定等直接在桌面右键集合设置。
        </Typography>
        <Box sx={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 2 }}>
          {cols.map((c) => (
            <Paper
              key={c.id}
              id={`col-card-${c.id}`}
              className="glass-sheen"
              sx={{
                p: 2, pt: 2.25, display: "flex", flexDirection: "column", gap: 1.25, position: "relative", overflow: "hidden",
                opacity: c.visible ? 1 : 0.7, transition: "box-shadow .3s, opacity .2s",
                ...(flash === c.id ? { boxShadow: `0 0 0 3px ${c.color}, var(--shadow)` } : {}),
                "&::after": { content: '""', position: "absolute", left: 0, right: 0, top: 0, height: 4, background: `linear-gradient(90deg, ${c.color}, color-mix(in srgb, ${c.color} 40%, transparent))` },
              }}
            >
              <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                <Box sx={{ width: 10, height: 10, borderRadius: "50%", bgcolor: c.color, boxShadow: `0 0 8px ${c.color}`, flexShrink: 0 }} />
                <Typography variant="h3" noWrap sx={{ flex: 1 }} title={c.name}>{c.name}</Typography>
                <Chip size="small" variant="outlined" label={KIND_LABEL[c.kind]} />
                <Tooltip title={c.visible ? "在桌面上显示（点击隐藏）" : "已隐藏（点击显示）"}>
                  <IconButton size="small" onClick={() => patch({ id: c.id, visible: !c.visible })} sx={{ color: c.visible ? "primary.main" : "text.secondary" }}>
                    {c.visible ? <VisibilityRounded fontSize="small" /> : <VisibilityOffRounded fontSize="small" />}
                  </IconButton>
                </Tooltip>
              </Stack>
              {c.kind === "collection" && (
                <Stack>
                  <FormControlLabel sx={{ m: 0 }} control={<Checkbox checked={c.dirs} onChange={() => patch({ id: c.id, dirs: !c.dirs })} />}
                    label={<Typography variant="body2">收纳桌面文件夹</Typography>} />
                  <FormControlLabel sx={{ m: 0 }} control={<Checkbox checked={c.catch_all} onChange={() => patch({ id: c.id, catch_all: !c.catch_all })} />}
                    label={<Typography variant="body2">兜底集合（收纳其余所有文件）</Typography>} />
                  {(c.exts.length > 0 || c.keywords.length > 0) && (
                    <Stack direction="row" spacing={0.5} useFlexGap sx={{ flexWrap: "wrap", mt: 0.5 }}>
                      {c.exts.slice(0, 6).map((e) => <Chip key={e} size="small" label={`.${e}`} />)}
                      {c.keywords.slice(0, 4).map((k) => <Chip key={k} size="small" variant="outlined" label={k} />)}
                    </Stack>
                  )}
                  {c.refs.length > 0 && <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5 }}>另含 {c.refs.length} 个快捷引用</Typography>}
                </Stack>
              )}
              {c.kind === "folder" && <Typography variant="body2" color="text.secondary" noWrap title={c.folder ?? ""}>{c.folder}</Typography>}
              {c.kind === "dropbox" && <Typography variant="body2" color="text.secondary">暂存 {c.refs.length} 个文件引用</Typography>}
              {c.kind === "disk" && <Typography variant="body2" color="text.secondary">显示所有已挂载的磁盘与容量</Typography>}
              <Box sx={{ flex: 1 }} />
              <Stack direction="row" sx={{ alignItems: "center", borderTop: "1px solid var(--line)", pt: 1, mt: 0.5 }}>
                <Typography variant="caption" color="text.secondary" sx={{ flex: 1 }}>透明度 {c.transparency ?? 0}%</Typography>
                <Button size="small" color="error" startIcon={<DeleteOutlineRounded />} onClick={() => remove(c)}>删除</Button>
              </Stack>
            </Paper>
          ))}
        </Box>
      </Fold>

      <Box sx={{ mt: 3.5 }}>
        <Typography variant="h2" sx={{ mb: 1.5 }}>桌面小组件（{widgets.length}）</Typography>
        <Box sx={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 1.5 }}>
          {WIDGETS.map(([k, icon, title, sub, color]) => (
            <CreateCard key={k} icon={icon} title={title} sub={sub} color={color}
              onClick={async () => { try { await api.createWidget(k); toast(`已把${title}放到桌面`); load(); } catch (e) { fail(e); } }} />
          ))}
        </Box>
        {widgets.length > 0 && (
          <Paper sx={{ mt: 1.5, overflow: "hidden" }}>
            {widgets.map((w) => (
              <Row
                key={w.id}
                actions={
                  <>
                    <ToggleButtonGroup size="small" exclusive value={w.size}
                      onChange={async (_, v: WidgetSize | null) => { if (v) { await api.updateWidget({ id: w.id, size: v }); load(); } }}>
                      <ToggleButton value="s">小</ToggleButton>
                      <ToggleButton value="m">中</ToggleButton>
                      <ToggleButton value="l">大</ToggleButton>
                    </ToggleButtonGroup>
                    <Tooltip title={w.visible ? "显示中" : "已隐藏"}>
                      <Switch checked={w.visible} onChange={async () => { await api.updateWidget({ id: w.id, visible: !w.visible }); load(); }} />
                    </Tooltip>
                    <Tooltip title="删除小组件">
                      <IconButton size="small" onClick={async () => { await api.deleteWidget(w.id); load(); }} sx={{ "&:hover": { color: "error.main" } }}>
                        <DeleteOutlineRounded fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </>
                }
              >
                <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
                  <IconTile color={w.kind === "memory" ? "#ec4899" : "#0ea5e9"} size={32}>{w.kind === "memory" ? <LeaderboardRounded /> : <SpeedRounded />}</IconTile>
                  <Box>
                    <Typography variant="subtitle1">{w.kind === "memory" ? "内存排行" : "系统概览"}</Typography>
                    <Typography variant="caption" color="text.secondary">拖动标题栏移动，拖动边缘缩放；右键可改大小或删除</Typography>
                  </Box>
                </Stack>
              </Row>
            ))}
          </Paper>
        )}
      </Box>

      {unassigned.length > 0 && (
        <Section sx={{ mt: 3.5 }} title={`未归入任何集合的桌面文件（${unassigned.length}）`}
          subtitle="隐藏系统桌面图标后，这些文件将不可见。可设置一个「兜底集合」，或把它们拖进某个集合。">
          <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: "wrap" }}>
            {unassigned.slice(0, 40).map((i) => <Chip key={i.path} size="small" variant="outlined" label={i.name} title={i.path} sx={{ maxWidth: 220 }} />)}
            {unassigned.length > 40 && <Chip size="small" label={`+${unassigned.length - 40}`} />}
          </Stack>
        </Section>
      )}
    </>
  );
}

function CreateCard({ icon, title, sub, color, onClick }: { icon: ReactNode; title: string; sub: string; color: string; onClick: () => void }) {
  return (
    <Paper
      component={ButtonBase}
      onClick={onClick}
      className="glass-sheen"
      sx={{
        p: 1.75, gap: 1.5, justifyContent: "flex-start", textAlign: "left", width: "100%",
        transition: "transform .18s ease, box-shadow .18s ease, border-color .18s ease",
        "&:hover": { transform: "translateY(-2px)", borderColor: `color-mix(in srgb, ${color} 55%, transparent)`, boxShadow: `0 12px 30px color-mix(in srgb, ${color} 28%, transparent), var(--hi)` },
      }}
    >
      <IconTile color={color}>{icon}</IconTile>
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="subtitle1" noWrap>{title}</Typography>
        <Typography variant="caption" color="text.secondary" noWrap component="div">{sub}</Typography>
      </Box>
    </Paper>
  );
}
