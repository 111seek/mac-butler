import { useState, type ReactNode } from "react";
import { Box, Button, CircularProgress, Collapse, IconButton, Paper, Stack, Typography, type SxProps, type Theme } from "@mui/material";
import ExpandMoreRounded from "@mui/icons-material/ExpandMoreRounded";

/** 页面标题行：标题 + 副标题 + 右侧操作 */
export function PageHeader({ title, subtitle, actions }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <Stack direction="row" spacing={2} sx={{ alignItems: "flex-start", justifyContent: "space-between", mb: 2.5 }}>
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="h1">{title}</Typography>
        {subtitle && <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{subtitle}</Typography>}
      </Box>
      {actions && <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexShrink: 0 }}>{actions}</Stack>}
    </Stack>
  );
}

/** 玻璃面板：带可选标题和右侧操作；带斜向高光 */
export function Section({
  title, subtitle, actions, children, sx, pad = true,
}: { title?: ReactNode; subtitle?: ReactNode; actions?: ReactNode; children?: ReactNode; sx?: SxProps<Theme>; pad?: boolean }) {
  return (
    <Paper className="glass-sheen" sx={[{ p: pad ? 2.25 : 0, overflow: "hidden" }, ...(Array.isArray(sx) ? sx : [sx])]}>
      {(title || actions) && (
        <Stack direction="row" spacing={1.5} sx={{ alignItems: "center", mb: pad ? 1.75 : 0, px: pad ? 0 : 2.25, pt: pad ? 0 : 2 }}>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            {title && <Typography variant="h2">{title}</Typography>}
            {subtitle && <Typography variant="caption" color="text.secondary">{subtitle}</Typography>}
          </Box>
          {actions}
        </Stack>
      )}
      {children}
    </Paper>
  );
}

/** 可折叠分区标题，折叠状态记在 localStorage */
export function Fold({ title, storageKey, defaultOpen = true, actions, children }: {
  title: ReactNode; storageKey: string; defaultOpen?: boolean; actions?: ReactNode; children: ReactNode;
}) {
  const [open, setOpen] = useState(() => {
    const v = localStorage.getItem(storageKey);
    return v === null ? defaultOpen : v === "1";
  });
  const toggle = () => setOpen((o) => { localStorage.setItem(storageKey, o ? "0" : "1"); return !o; });
  return (
    <Box sx={{ mt: 3.5 }}>
      <Stack direction="row" spacing={1} sx={{ alignItems: "center", mb: 1.5 }}>
        <Stack direction="row" spacing={0.5} onClick={toggle}
          sx={{ alignItems: "center", cursor: "pointer", "&:hover h2": { color: "primary.main" } }}>
          <Typography variant="h2">{title}</Typography>
          <IconButton size="small" sx={{ transform: open ? "none" : "rotate(-90deg)", transition: "transform .2s" }}>
            <ExpandMoreRounded fontSize="small" />
          </IconButton>
        </Stack>
        <Box sx={{ flex: 1 }} />
        {actions}
      </Stack>
      <Collapse in={open} unmountOnExit>{children}</Collapse>
    </Box>
  );
}

/** 渐变图标方块 */
export function IconTile({ children, color = "#3b6cff", size = 38 }: { children: ReactNode; color?: string; size?: number }) {
  return (
    <Box
      sx={{
        width: size, height: size, borderRadius: `${Math.round(size * 0.3)}px`, flexShrink: 0,
        display: "grid", placeItems: "center", color: "#fff",
        background: `linear-gradient(145deg, color-mix(in srgb, ${color} 70%, #fff), ${color})`,
        boxShadow: `0 6px 16px color-mix(in srgb, ${color} 35%, transparent), inset 0 1px 0 rgba(255,255,255,.45)`,
        "& svg": { fontSize: size * 0.55 },
      }}
    >
      {children}
    </Box>
  );
}

/** 空状态 / 首次扫描：大圆形按钮 + 说明 */
export function ScanHero({ icon, title, desc, busy, onScan, label = "开始扫描" }: {
  icon: ReactNode; title: string; desc: string; busy: boolean; onScan: () => void; label?: string;
}) {
  return (
    <Section sx={{ py: 7 }}>
      <Stack spacing={2.5} sx={{ alignItems: "center", textAlign: "center" }}>
        <Box sx={{ position: "relative", width: 132, height: 132 }}>
          <Box
            component="button"
            onClick={onScan}
            disabled={busy}
            sx={{
              all: "unset", cursor: busy ? "default" : "pointer", position: "absolute", inset: 10, borderRadius: "50%",
              display: "grid", placeItems: "center", color: "#fff",
              background: "radial-gradient(circle at 30% 25%, #8fb0ff, #3b6cff 60%, #2a52d6)",
              boxShadow: "0 18px 40px rgba(59,108,255,.45), inset 0 2px 0 rgba(255,255,255,.45), inset 0 -6px 16px rgba(0,0,0,.18)",
              transition: "transform .2s ease, box-shadow .2s ease",
              "&:hover:not(:disabled)": { transform: "scale(1.04)", boxShadow: "0 22px 50px rgba(59,108,255,.55), inset 0 2px 0 rgba(255,255,255,.45)" },
              "& svg": { fontSize: 44 },
            }}
          >
            {icon}
          </Box>
          {busy && <CircularProgress size={132} thickness={1.6} sx={{ position: "absolute", inset: 0, color: "primary.light" }} />}
        </Box>
        <Box>
          <Typography variant="h2">{busy ? "正在扫描…" : title}</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75, maxWidth: 440 }}>{desc}</Typography>
        </Box>
        {!busy && <Button variant="contained" size="large" onClick={onScan}>{label}</Button>}
      </Stack>
    </Section>
  );
}

/** 列表行：左侧内容 + 右侧操作，带分隔线 */
export function Row({ children, actions, onClick, sx }: { children: ReactNode; actions?: ReactNode; onClick?: () => void; sx?: SxProps<Theme> }) {
  return (
    <Stack
      direction="row"
      spacing={1.5}
      onClick={onClick}
      sx={[
        {
          alignItems: "center", px: 2.25, py: 1.25, borderBottom: "1px solid var(--line)",
          "&:last-child": { borderBottom: 0 },
          ...(onClick ? { cursor: "pointer", "&:hover": { background: "var(--hover)" } } : {}),
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      <Box sx={{ flex: 1, minWidth: 0 }}>{children}</Box>
      {actions && <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexShrink: 0 }} onClick={(e) => e.stopPropagation()}>{actions}</Stack>}
    </Stack>
  );
}

/** 0–100 占用率对应的颜色 */
export function levelColor(pct: number, invert = false) {
  const p = invert ? 100 - pct : pct;
  return p < 60 ? "#34c759" : p < 85 ? "#ff9f0a" : "#ff3b30";
}
