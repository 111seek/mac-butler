import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import {
  Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Slide, Snackbar, Typography,
} from "@mui/material";
import WarningAmberRounded from "@mui/icons-material/WarningAmberRounded";
import HelpOutlineRounded from "@mui/icons-material/HelpOutlineRounded";

export interface ConfirmOptions {
  title: string;
  message?: ReactNode;
  ok?: string;
  cancel?: string;
  /** 危险操作：确定按钮显示为红色 */
  danger?: boolean;
}
export interface ToastOptions {
  severity?: "success" | "info" | "warning" | "error";
  action?: { label: string; onClick: () => void };
  duration?: number;
}

type ConfirmFn = (o: ConfirmOptions) => Promise<boolean>;
type ToastFn = (msg: string, o?: ToastOptions) => void;

const Ctx = createContext<{ confirm: ConfirmFn; toast: ToastFn } | null>(null);

/** 玻璃风格的确认框 + 底部提示条，替代原生 confirm 与页内 toast。 */
export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [dlg, setDlg] = useState<(ConfirmOptions & { open: boolean }) | null>(null);
  const resolver = useRef<(v: boolean) => void>(undefined);
  const [snack, setSnack] = useState<{ key: number; msg: string; o: ToastOptions } | null>(null);
  const [snackOpen, setSnackOpen] = useState(false);

  const confirm = useCallback<ConfirmFn>((o) => {
    setDlg({ ...o, open: true });
    return new Promise<boolean>((res) => { resolver.current = res; });
  }, []);

  const close = (v: boolean) => {
    resolver.current?.(v);
    resolver.current = undefined;
    setDlg((d) => (d ? { ...d, open: false } : d));
  };

  const toast = useCallback<ToastFn>((msg, o = {}) => {
    if (!msg) return;
    const severity = o.severity ?? (/失败|错误|error|denied|无法|不存在/i.test(msg) ? "error" : "success");
    setSnack({ key: Date.now(), msg, o: { ...o, severity } });
    setSnackOpen(true);
  }, []);

  return (
    <Ctx.Provider value={{ confirm, toast }}>
      {children}
      <Dialog
        open={!!dlg?.open}
        onClose={() => close(false)}
        maxWidth="xs"
        fullWidth
        slotProps={{ transition: { onExited: () => setDlg(null) } }}
      >
        {dlg && (
          <>
            <DialogTitle component="div" sx={{ display: "flex", alignItems: "center", gap: 1.25 }}>
              <Box
                sx={{
                  width: 34, height: 34, borderRadius: "11px", flexShrink: 0, display: "grid", placeItems: "center",
                  color: "#fff",
                  background: dlg.danger ? "linear-gradient(180deg,#ff6b62,#ff3b30)" : "linear-gradient(180deg,#6b94ff,#3d66f2)",
                  boxShadow: "inset 0 1px 0 rgba(255,255,255,.4)",
                }}
              >
                {dlg.danger ? <WarningAmberRounded fontSize="small" /> : <HelpOutlineRounded fontSize="small" />}
              </Box>
              <Typography variant="h3" component="span" sx={{ fontSize: 16, fontWeight: 700 }}>{dlg.title}</Typography>
            </DialogTitle>
            {dlg.message && (
              <DialogContent sx={{ pt: "4px !important" }}>
                {typeof dlg.message === "string"
                  ? <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: "pre-line" }}>{dlg.message}</Typography>
                  : dlg.message}
              </DialogContent>
            )}
            <DialogActions>
              <Button variant="outlined" color="inherit" onClick={() => close(false)}>{dlg.cancel ?? "取消"}</Button>
              <Button variant="contained" color={dlg.danger ? "error" : "primary"} onClick={() => close(true)} autoFocus>
                {dlg.ok ?? "确定"}
              </Button>
            </DialogActions>
          </>
        )}
      </Dialog>
      <Snackbar
        key={snack?.key}
        open={snackOpen}
        autoHideDuration={snack?.o.duration ?? (snack?.o.action ? 6000 : 3500)}
        onClose={(_, reason) => reason !== "clickaway" && setSnackOpen(false)}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
        slots={{ transition: Slide }}
      >
        {snack ? (
          <Alert
            severity={snack.o.severity}
            variant="standard"
            onClose={() => setSnackOpen(false)}
            sx={{
              minWidth: 320, maxWidth: 560, fontSize: 13,
              background: (t) => (t.palette.mode === "dark" ? "rgba(44,46,58,.9)" : "rgba(255,255,255,.9)"),
              backdropFilter: "blur(30px) saturate(190%)",
              boxShadow: "var(--shadow), var(--hi)",
            }}
            action={snack.o.action ? (
              <Button size="small" onClick={() => { snack.o.action!.onClick(); setSnackOpen(false); }}>{snack.o.action.label}</Button>
            ) : undefined}
          >
            {snack.msg}
          </Alert>
        ) : undefined}
      </Snackbar>
    </Ctx.Provider>
  );
}

function useFeedback() {
  const c = useContext(Ctx);
  if (!c) throw new Error("FeedbackProvider missing");
  return c;
}
export const useConfirm = () => useFeedback().confirm;
export const useToast = () => useFeedback().toast;
