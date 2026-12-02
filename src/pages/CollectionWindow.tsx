import { useCallback, useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import { startDrag } from "@crabnebula/tauri-plugin-drag";
import { Box, Button, Fade, IconButton, InputBase, LinearProgress, Paper, Stack, TextField, Typography } from "@mui/material";
import ExpandMoreRounded from "@mui/icons-material/ExpandMoreRounded";
import MoreHorizRounded from "@mui/icons-material/MoreHorizRounded";
import LockRounded from "@mui/icons-material/LockRounded";
import CallMadeRounded from "@mui/icons-material/CallMadeRounded";
import { api, CItem, Collection, errMsg, fmtBytes, fmtDate, iconUrl, Volume } from "../api";

/** 常用表情：文件夹 / 工作 / 项目类为主，也可以粘贴任意 emoji */
const EMOJIS = [
  "📁", "📂", "🗂️", "💼", "📊", "📈", "📉", "🧾",
  "📝", "🗒️", "📋", "💰", "🏦", "🎯", "🚀", "🛠️",
  "⚙️", "🧪", "🎨", "📦", "🗄️", "⭐", "🔥", "✅",
  "🕒", "🏠", "📚", "🎓", "🧮", "🔍", "💡", "🔖",
];

/** 折叠按钮的箭头朝向：跟随标题栏位置 */
const CHEVRON_ROT: Record<string, [number, number]> = {
  // [展开时, 折叠时] 的旋转角度（ExpandMore 默认朝下）
  top: [0, -90], bottom: [180, 180], left: [90, -90], right: [-90, 90], inside: [0, -90],
};

/** 悬浮在 Mac 桌面上的单个集合窗口。 */
export default function CollectionWindow({ id }: { id: string }) {
  const [col, setCol] = useState<Collection | null>(null);
  const [items, setItems] = useState<CItem[]>([]);
  const [vols, setVols] = useState<Volume[]>([]);
  const [renaming, setRenaming] = useState(location.hash.includes("rename=1"));
  const [dropHover, setDropHover] = useState(false);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [toast, setToast] = useState("");
  const [emojiFor, setEmojiFor] = useState<string | null>(null);
  const [emojiValue, setEmojiValue] = useState("");
  const itemsRef = useRef<CItem[]>([]);
  /** 背景透明度 0–100（拖动滑块时实时更新，不等整份数据刷新） */
  const [transp, setTransp] = useState(0);
  const kindRef = useRef<string>("");
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const load = useCallback(async () => {
    const c = await api.getCollection(id);
    if (!c) return;
    setCol(c);
    setTransp(c.transparency ?? 0);
    kindRef.current = c.kind;
    if (c.kind === "disk") setVols(await api.listVolumes());
    else setItems(await api.collectionItems(id));
  }, [id]);

  itemsRef.current = items;

  useEffect(() => {
    load();
    const uns = [
      listen("collections-changed", load),
      listen("desktop-changed", load),
      listen<string>("start-rename", (e) => e.payload === id && setRenaming(true)),
      listen<[string, number]>("collection-transparency", (e) => e.payload[0] === id && setTransp(e.payload[1])),
      listen<string>("edit-emoji", (e) => {
        const it = itemsRef.current.find((x) => x.path === e.payload);
        if (!it) return;
        setEmojiFor(it.path);
        setEmojiValue(it.emoji ?? "");
      }),
      getCurrentWebviewWindow().onDragDropEvent(async (e) => {
        const p = e.payload;
        if (p.type === "enter" || p.type === "over") setDropHover(true);
        else if (p.type === "leave") setDropHover(false);
        else if (p.type === "drop") {
          setDropHover(false);
          try {
            const n = await api.addToCollection(id, p.paths);
            if (n) flash(`已移入本集合（${n} 项）。桌面不再保留，右键文件 →「移回桌面」可还原。`);
          } catch (err) { flash(errMsg(err)); }
        }
      }),
    ];
    const t = setInterval(() => kindRef.current === "disk" || kindRef.current === "folder" ? load() : null, 10000);
    return () => { uns.forEach((u) => u.then((f) => f())); clearInterval(t); };
  }, [id, load]);

  const flash = (m: string) => {
    clearTimeout(toastTimer.current);
    setToast(m);
    toastTimer.current = setTimeout(() => setToast(""), 3500);
  };

  if (!col) return <div className="cw-root" />;

  const rename = async (name: string) => {
    setRenaming(false);
    if (name.trim() && name !== col.name) await api.updateCollection({ id, name });
  };

  const onHeadMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0 || col.locked || (e.target as HTMLElement).closest(".cw-nodrag")) return;
    getCurrentWindow().startDragging();
  };

  const onItemMouseDown = (e: React.MouseEvent, it: CItem) => {
    if (e.button !== 0) return;
    const sx = e.clientX, sy = e.clientY;
    const paths = sel.has(it.path) ? [...sel] : [it.path];
    // 集合里的实体文件用「移动」拖出：拖到桌面/Finder 后集合中不再保留，避免出现两份；快捷引用仍按拷贝处理
    const owned = (col?.kind === "collection" || col?.kind === "dropbox") && paths.every((p) => !col?.refs.includes(p));
    const iconP = api.iconFile(it.path).catch(() => "");
    const move = async (ev: MouseEvent) => {
      if (Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy) < 6) return;
      cleanup();
      const icon = await iconP;
      try {
        await startDrag({ item: paths, icon, mode: owned ? "move" : "copy" }, (r) => {
          if (owned && r.result === "Dropped") api.dragFinished(paths).catch(() => {});
        });
      } catch (err) { console.error(err); }
    };
    const cleanup = () => { window.removeEventListener("mousemove", move); window.removeEventListener("mouseup", cleanup); };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", cleanup);
  };

  const onItemClick = (e: React.MouseEvent, it: CItem) => {
    e.stopPropagation();
    const s = new Set(e.metaKey ? sel : []);
    e.metaKey && sel.has(it.path) ? s.delete(it.path) : s.add(it.path);
    setSel(s);
  };

  const onItemContext = (e: React.MouseEvent, it: CItem) => {
    e.preventDefault();
    e.stopPropagation();
    if (!sel.has(it.path)) setSel(new Set([it.path]));
    api.popupMenu(id, it.path);
  };

  const mode = col.view || "icon";
  const pos = col.title_pos || "top";
  // 列表 / 迷你样式使用固定的小图标
  const size = mode === "list" ? 20 : mode === "mini" ? 16 : col.icon_size || 48;
  // 标题栏尺寸跟随字号：与 Rust 端 header_h() 的算法保持一致
  const headBase = mode === "mini" ? 24 : 34;
  const ts = col.title_size || (mode === "mini" ? 11 : 13);
  const head = col.title_size ? Math.max(headBase, ts + (mode === "mini" ? 12 : 16)) : headBase;
  const rot = CHEVRON_ROT[pos] ?? CHEVRON_ROT.top;
  const btn = mode === "mini" ? 18 : 22;
  const empty = {
    collection: col.catch_all ? "未被其他集合认领的桌面文件会移到这里" : "把桌面文件拖到这里（会从桌面移入集合），或右键设置自动归类规则",
    folder: col.folder ? "这个文件夹是空的，或没有访问权限" : "右键 → 选择文件夹…",
    dropbox: "拖入文件暂存（桌面文件会移入这里），需要时再拖出使用",
    disk: "",
  }[col.kind];

  return (
    <div
      className={`cw-root tp-${pos} v-${mode} ${col.locked ? "locked" : ""} ${dropHover ? "drop" : ""} ${col.collapsed ? "collapsed" : ""}`}
      style={{
        ["--c" as string]: col.color,
        ["--a" as string]: String(1 - transp / 100),
        ["--ts" as string]: `${ts}px`,
        ["--hh" as string]: `${head}px`,
        ["--hw" as string]: `${head}px`,
      }}
      onContextMenu={(e) => { e.preventDefault(); api.popupMenu(id); }}
      onClick={() => setSel(new Set())}
    >
      <header
        className="cw-head"
        onMouseDown={onHeadMouseDown}
        title={col.locked ? "已锁定位置，右键 →「锁定位置」可解锁" : col.folder ?? ""}
      >
        <span className="cw-dot" />
        {renaming ? (
          <InputBase
            className="cw-rename cw-nodrag"
            autoFocus
            defaultValue={col.name}
            onFocus={(e) => e.target.select()}
            onBlur={(e) => rename(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") (e.target as HTMLInputElement).blur();
              if (e.key === "Escape") setRenaming(false);
            }}
            sx={{ color: "#fff", font: "inherit", "& input": { p: 0 } }}
          />
        ) : (
          <span className="cw-title cw-nodrag" onDoubleClick={() => !col.locked && setRenaming(true)}>{col.name}</span>
        )}
        {col.locked && <LockRounded className="cw-lock" sx={{ fontSize: 11, opacity: 0.55 }} />}
        <span className="cw-count">{col.kind === "disk" ? vols.length : items.length}</span>
        <IconButton
          className="cw-btn cw-nodrag"
          title={col.collapsed ? "展开" : "折叠"}
          sx={{ width: btn, height: btn, p: 0 }}
          onClick={(e) => { e.stopPropagation(); api.setCollapsed(id, !col.collapsed); }}
        >
          <ExpandMoreRounded sx={{ fontSize: btn - 4, transform: `rotate(${col.collapsed ? rot[1] : rot[0]}deg)`, transition: "transform .2s" }} />
        </IconButton>
        <IconButton
          className="cw-btn cw-nodrag"
          title="菜单"
          sx={{ width: btn, height: btn, p: 0 }}
          onClick={(e) => { e.stopPropagation(); api.popupMenu(id); }}
        >
          <MoreHorizRounded sx={{ fontSize: btn - 4 }} />
        </IconButton>
      </header>

      {!col.collapsed && (
        <div className="cw-body">
          {col.kind === "disk" ? (
            <Stack spacing={1}>
              {vols.map((v) => {
                const pct = v.total ? ((v.total - v.available) / v.total) * 100 : 0;
                const tone = pct > 90 ? "#ff453a" : pct > 75 ? "#ff9f0a" : col.color;
                return (
                  <Stack key={v.mount} direction="row" spacing={1.25} className="cw-disk" onDoubleClick={() => api.openPath(v.mount)} title="双击打开" sx={{ alignItems: "center" }}>
                    <img src={iconUrl(v.mount, 40)} width={36} height={36} draggable={false} />
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography sx={{ fontSize: 13, fontWeight: 600 }} noWrap>{v.name}</Typography>
                      <LinearProgress variant="determinate" value={pct} sx={{ my: 0.5, "& .MuiLinearProgress-bar": { bgcolor: tone, boxShadow: `0 0 6px ${tone}` } }} />
                      <Typography sx={{ fontSize: 11, opacity: 0.75 }}>可用 {fmtBytes(v.available)} / 共 {fmtBytes(v.total)}</Typography>
                    </Box>
                  </Stack>
                );
              })}
            </Stack>
          ) : items.length ? (
            <div
              className={mode === "icon" ? "cw-grid" : mode === "list" ? "cw-list" : "cw-mini"}
              style={mode === "icon" ? { gridTemplateColumns: `repeat(auto-fill, minmax(${size + 30}px, 1fr))` } : undefined}
            >
              {items.map((it) => (
                <div
                  key={it.path}
                  className={`cw-item ${sel.has(it.path) ? "sel" : ""}`}
                  title={`${it.name}${it.size ? `\n${fmtBytes(it.size)}` : ""}${it.is_ref ? "\n（快捷引用：" + it.path + "）" : ""}`}
                  onMouseDown={(e) => onItemMouseDown(e, it)}
                  onClick={(e) => onItemClick(e, it)}
                  onDoubleClick={() => api.openPath(it.path)}
                  onContextMenu={(e) => onItemContext(e, it)}
                >
                  <div className="cw-icon" style={{ width: size, height: size }}>
                    {it.emoji ? (
                      <span className="cw-emoji" style={{ fontSize: size * 0.82 }}>{it.emoji}</span>
                    ) : (
                      <img src={iconUrl(it.path, size, it.modified)} width={size} height={size} draggable={false} loading="lazy" />
                    )}
                    {it.is_ref && col.kind === "collection" && <span className="cw-alias"><CallMadeRounded sx={{ fontSize: 9 }} /></span>}
                  </div>
                  <div className="cw-name">{it.name}</div>
                  {mode === "list" && (
                    <>
                      <div className="cw-meta">{it.is_dir ? "文件夹" : fmtBytes(it.size)}</div>
                      <div className="cw-meta date">{fmtDate(it.modified)}</div>
                    </>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="cw-empty">{empty}</div>
          )}
        </div>
      )}

      {emojiFor && (
        <Box
          onClick={() => setEmojiFor(null)}
          sx={{ position: "fixed", inset: 0, zIndex: 20, display: "grid", placeItems: "center", background: "rgba(0,0,0,.4)", p: 1 }}
        >
          <Paper onClick={(e) => e.stopPropagation()} sx={{ width: "min(320px, 100%)", p: 1.5, borderRadius: "14px", textShadow: "none", display: "flex", flexDirection: "column", gap: 1.25 }}>
            <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between" }}>
              <Typography sx={{ fontSize: 13, fontWeight: 650 }}>设置表情</Typography>
              <Typography sx={{ fontSize: 22, lineHeight: 1 }}>{emojiValue || "—"}</Typography>
            </Stack>
            <TextField
              size="small"
              placeholder="也可以直接粘贴任意 emoji"
              value={emojiValue}
              autoFocus
              onChange={(e) => setEmojiValue(e.target.value)}
            />
            <Box sx={{ display: "grid", gridTemplateColumns: "repeat(8, 1fr)", gap: 0.4, maxHeight: 168, overflowY: "auto" }}>
              {EMOJIS.map((em) => (
                <IconButton
                  key={em}
                  onClick={() => setEmojiValue(em)}
                  sx={{
                    fontSize: 18, lineHeight: 1, p: 0.6, borderRadius: "8px",
                    border: "1px solid transparent",
                    ...(emojiValue === em ? { background: "rgba(255,255,255,.22)", borderColor: "rgba(255,255,255,.3)" } : {}),
                  }}
                >{em}</IconButton>
              ))}
            </Box>
            <Stack direction="row" spacing={0.75} sx={{ justifyContent: "flex-end" }}>
              <Button size="small" variant="outlined" color="inherit" onClick={() => setEmojiFor(null)}>取消</Button>
              <Button size="small" color="error" onClick={async () => { await api.setItemEmoji(emojiFor, null); setEmojiFor(null); }}>恢复图标</Button>
              <Button size="small" variant="contained" onClick={async () => { await api.setItemEmoji(emojiFor, emojiValue); setEmojiFor(null); }}>保存</Button>
            </Stack>
          </Paper>
        </Box>
      )}
      <Fade in={!!toast}>
        <Paper className="cw-toast" sx={{ borderRadius: "10px", px: 1.25, py: 0.75, textShadow: "none" }}>
          <Typography sx={{ fontSize: 11.5 }}>{toast}</Typography>
        </Paper>
      </Fade>
    </div>
  );
}
