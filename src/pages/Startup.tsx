import { useEffect, useState } from "react";
import { Alert, Box, Button, Chip, Paper, Skeleton, Stack, Switch, Tooltip, Typography } from "@mui/material";
import RefreshRounded from "@mui/icons-material/RefreshRounded";
import LoginRounded from "@mui/icons-material/LoginRounded";
import PersonRounded from "@mui/icons-material/PersonRounded";
import AdminPanelSettingsRounded from "@mui/icons-material/AdminPanelSettingsRounded";
import RemoveCircleOutlineRounded from "@mui/icons-material/RemoveCircleOutlineRounded";
import LockRounded from "@mui/icons-material/LockRounded";
import { api, errMsg, StartupItem } from "../api";
import { IconTile, PageHeader, Row } from "../ui/Glass";
import { useConfirm, useToast } from "../ui/feedback";

const sourceStyle = (s: string): [React.ReactNode, string] =>
  s === "登录项" ? [<LoginRounded />, "#10b981"] : /系统|Daemon/i.test(s) ? [<AdminPanelSettingsRounded />, "#64748b"] : [<PersonRounded />, "#3b6cff"];

/** 启动项管理：登录项 + LaunchAgents/Daemons。系统级项目只读。 */
export default function Startup() {
  const [items, setItems] = useState<StartupItem[] | null>(null);
  const [busy, setBusy] = useState(false);
  const confirm = useConfirm();
  const toast = useToast();

  const load = async () => {
    setBusy(true);
    try { setItems(await api.listStartupItems()); } catch (e) { toast(errMsg(e), { severity: "error" }); }
    setBusy(false);
  };
  useEffect(() => { load(); }, []);

  const toggle = async (it: StartupItem) => {
    // 先乐观更新，开关立即响应
    setItems((xs) => xs?.map((x) => (x === it ? { ...x, enabled: !x.enabled } : x)) ?? xs);
    try {
      await api.setLaunchAgentEnabled(it.path, !it.enabled);
      toast(`${it.enabled ? "已禁用" : "已启用"}：${it.label}`);
      load();
    } catch (e) { toast(errMsg(e), { severity: "error" }); load(); }
  };
  const removeLogin = async (it: StartupItem) => {
    if (!(await confirm({ title: `移除登录项「${it.label}」？`, message: "不会删除应用本身。", ok: "移除", danger: true }))) return;
    try { await api.removeLoginItem(it.label); toast(`已移除登录项：${it.label}`); load(); } catch (e) { toast(errMsg(e), { severity: "error" }); }
  };

  const list = items ?? [];
  const sources = [...new Set(list.map((i) => i.source))];
  const hasLogin = list.some((i) => i.kind === "login_item");
  const enabled = list.filter((i) => i.enabled).length;

  return (
    <>
      <PageHeader
        title="启动项"
        subtitle="禁用不必要的启动项可加快开机速度；禁用使用 launchctl disable，随时可以重新启用"
        actions={<Button variant="outlined" color="inherit" size="small" startIcon={<RefreshRounded />} onClick={load} disabled={busy}>{busy ? "读取中…" : "刷新"}</Button>}
      />

      <Box sx={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 2, mb: 2 }}>
        <Stat label="启动项总数" value={items ? list.length : "–"} color="#3b6cff" />
        <Stat label="已启用" value={items ? enabled : "–"} color="#34c759" />
        <Stat label="已禁用" value={items ? list.length - enabled : "–"} color="#8e8e93" />
      </Box>

      {items && !hasLogin && !busy && (
        <Alert severity="warning" sx={{ mb: 2 }}
          action={<Button size="small" color="inherit" onClick={() => api.openPrivacySettings("automation")}>打开自动化设置</Button>}>
          未读取到登录项：首次使用需允许「Mac 管家」控制「System Events」。
        </Alert>
      )}

      {!items && <Skeleton variant="rounded" height={260} sx={{ borderRadius: "20px" }} />}

      <Stack spacing={2.5}>
        {sources.map((s) => {
          const [icon, color] = sourceStyle(s);
          const group = list.filter((i) => i.source === s);
          return (
            <Box key={s}>
              <Stack direction="row" spacing={1.25} sx={{ alignItems: "center", mb: 1.25 }}>
                <IconTile color={color} size={28}>{icon}</IconTile>
                <Typography variant="h2">{s}</Typography>
                <Chip size="small" variant="outlined" label={group.length} />
              </Stack>
              <Paper sx={{ overflow: "hidden" }}>
                {group.map((it) => (
                  <Row
                    key={it.path + it.label}
                    sx={{ opacity: it.enabled ? 1 : 0.62, transition: "opacity .2s" }}
                    actions={
                      it.kind === "login_item" ? (
                        <Button size="small" variant="outlined" color="inherit" startIcon={<RemoveCircleOutlineRounded />} onClick={() => removeLogin(it)}>移除</Button>
                      ) : (
                        <Tooltip title={!it.editable ? "系统级启动项需要管理员权限，此处只读" : it.enabled ? "点击禁用" : "点击启用"}>
                          <span><Switch checked={it.enabled} disabled={!it.editable} onChange={() => toggle(it)} /></span>
                        </Tooltip>
                      )
                    }
                  >
                    <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                      <Typography variant="subtitle1" noWrap>{it.label}</Typography>
                      {!it.editable && <Chip size="small" icon={<LockRounded sx={{ fontSize: "13px !important" }} />} label="需管理员" variant="outlined" />}
                      {!it.enabled && <Chip size="small" label="已禁用" />}
                    </Stack>
                    <Typography variant="caption" color="text.secondary" noWrap component="div" title={it.program}>{it.program || it.path}</Typography>
                  </Row>
                ))}
              </Paper>
            </Box>
          );
        })}
      </Stack>
    </>
  );
}

function Stat({ label, value, color }: { label: string; value: number | string; color: string }) {
  return (
    <Paper className="glass-sheen" sx={{ px: 2.25, py: 1.75 }}>
      <Typography variant="caption" color="text.secondary">{label}</Typography>
      <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
        <Box sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: color, boxShadow: `0 0 8px ${color}` }} />
        <Typography sx={{ fontSize: 26, fontWeight: 750, fontVariantNumeric: "tabular-nums" }}>{value}</Typography>
      </Stack>
    </Paper>
  );
}
