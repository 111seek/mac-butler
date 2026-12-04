import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { api, type Overview } from "../api";

export const SAMPLE_SECONDS = 2;
const WINDOW_MS = 15 * 60_000;
type LoadSample = { at: number; cpu: number; memory: number };
type SystemLoad = { overview: Overview | null; history: LoadSample[]; failed: boolean };
const SystemLoadContext = createContext<SystemLoad | null>(null);

/** 跟随管理窗口生命周期采样，与当前功能页无关。 */
export function SystemLoadProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<SystemLoad>({ overview: null, history: [], failed: false });

  useEffect(() => {
    let alive = true;
    let pending = false;
    async function tick() {
      if (pending) return;
      pending = true;
      try {
        const overview = await api.systemOverview();
        if (!alive) return;
        const at = Date.now();
        const sample = { at, cpu: overview.cpu_usage, memory: overview.mem_total ? overview.mem_used / overview.mem_total * 100 : 0 };
        setData((previous) => ({
          overview, failed: false,
          history: [...previous.history.filter((item) => item.at > at - WINDOW_MS), sample],
        }));
      } catch {
        if (alive) setData((previous) => previous.failed ? previous : { ...previous, failed: true });
      } finally {
        pending = false;
      }
    }
    void tick();
    const timer = setInterval(tick, SAMPLE_SECONDS * 1000);
    return () => { alive = false; clearInterval(timer); };
  }, []);

  return <SystemLoadContext.Provider value={data}>{children}</SystemLoadContext.Provider>;
}

export function useSystemLoad() {
  const data = useContext(SystemLoadContext);
  if (!data) throw new Error("SystemLoadProvider missing");
  return data;
}
