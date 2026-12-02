import { useId, useRef, useState } from "react";
import { AppMem } from "../api";

/** 平滑曲线：用 Catmull-Rom 转三次贝塞尔，避免折线锯齿。 */
function smooth(points: [number, number][]): string {
  if (!points.length) return "";
  if (points.length === 1) return `M ${points[0][0]},${points[0][1]}`;
  let d = `M ${points[0][0]},${points[0][1]}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C ${c1x},${c1y} ${c2x},${c2y} ${p2[0]},${p2[1]}`;
  }
  return d;
}

/**
 * 迷你波浪图：渐变描边 + 柔和光晕 + 面积渐隐 + 末端亮点。
 * 用 viewBox 拉伸填满容器；描边用 non-scaling-stroke 保持粗细一致。
 */
export default function Sparkline({
  values, height = 26, color = "#3b6cff", max, glow = true, dot = true, strokeWidth = 1.8,
}: { values: number[]; height?: number; color?: string; max?: number; glow?: boolean; dot?: boolean; strokeWidth?: number }) {
  const gid = useId().replace(/:/g, "");
  const data = values.length > 1 ? values : values.length ? [values[0], values[0]] : [0, 0];
  const hi = Math.max(max ?? Math.max(...data), 1);
  const w = 100;
  const pad = 3;
  const step = w / (data.length - 1);
  const pts: [number, number][] = data.map((v, i) => [i * step, height - pad - (Math.min(v, hi) / hi) * (height - pad * 2)]);
  const line = smooth(pts);
  const area = `${line} L ${w},${height} L 0,${height} Z`;
  const last = pts[pts.length - 1];
  return (
    <span className="spark-wrap" style={{ position: "relative", display: "block", width: "100%", height: "100%" }}>
      <svg className="spark" viewBox={`0 0 ${w} ${height}`} preserveAspectRatio="none" role="img" aria-hidden="true">
        <defs>
          <linearGradient id={`${gid}a`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.32" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
          <linearGradient id={`${gid}s`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={color} stopOpacity="0.35" />
            <stop offset="100%" stopColor={color} stopOpacity="1" />
          </linearGradient>
        </defs>
        <path d={area} fill={`url(#${gid}a)`} />
        {glow && (
          <path d={line} fill="none" stroke={color} strokeOpacity="0.22" strokeWidth={strokeWidth * 3.2}
            strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        )}
        <path d={line} fill="none" stroke={`url(#${gid}s)`} strokeWidth={strokeWidth}
          strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
      {/* 末端圆点用 HTML 叠加，避免被 viewBox 非等比拉伸成椭圆 */}
      {dot && (
        <span
          style={{
            position: "absolute", right: -3, top: `calc(${(last[1] / height) * 100}% - 3px)`,
            width: 6, height: 6, borderRadius: "50%", background: "#fff",
            boxShadow: `0 0 0 2px ${color}, 0 0 8px ${color}`,
          }}
        />
      )}
    </span>
  );
}

export interface TrendSeries { label: string; color: string; values: number[]; unit?: string }

/**
 * 大尺寸趋势图（系统概览用）：多条平滑曲线 + 网格 + 悬浮指示线与数值提示。
 * 数值区间固定 0–max（默认 100，用于百分比）。
 */
export function TrendChart({ series, max = 100, height = 200, intervalSec = 2, formatValue, windowSeconds }: {
  series: TrendSeries[]; max?: number; height?: number; intervalSec?: number;
  formatValue?: (value: number) => string; windowSeconds?: number;
}) {
  const gid = useId().replace(/:/g, "");
  const box = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const n = Math.max(2, windowSeconds ? Math.floor(windowSeconds / intervalSec) + 1 : 0, ...series.map((s) => s.values.length));
  const W = 600;
  const H = height;
  const top = 10, bottom = 22;
  const y = (v: number) => top + (1 - Math.min(v, max) / max) * (H - top - bottom);
  // 右对齐：最新的采样总在最右侧
  const x = (i: number, len: number) => ((n - len + i) / (n - 1)) * W;

  const onMove = (e: React.MouseEvent) => {
    const r = box.current!.getBoundingClientRect();
    const i = Math.round(((e.clientX - r.left) / r.width) * (n - 1));
    setHover(Math.max(0, Math.min(n - 1, i)));
  };

  const hx = hover === null ? 0 : (hover / (n - 1)) * 100;
  const valueAt = (s: TrendSeries, i: number) => s.values[i - (n - s.values.length)];
  const secsAgo = hover === null ? 0 : (n - 1 - hover) * intervalSec;

  return (
    <div ref={box} style={{ position: "relative", height: H }} onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" width="100%" height={H} style={{ display: "block", overflow: "visible" }}>
        <defs>
          {series.map((s, k) => (
            <linearGradient key={k} id={`${gid}${k}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={s.color} stopOpacity="0.28" />
              <stop offset="100%" stopColor={s.color} stopOpacity="0" />
            </linearGradient>
          ))}
        </defs>
        {[0, 25, 50, 75, 100].map((g) => (
          <line key={g} x1="0" x2={W} y1={y((g / 100) * max)} y2={y((g / 100) * max)}
            stroke="currentColor" strokeOpacity={g === 0 ? 0.16 : 0.07} strokeDasharray={g === 0 ? "" : "3 5"} vectorEffect="non-scaling-stroke" />
        ))}
        {series.map((s, k) => {
          const pts: [number, number][] = s.values.map((v, i) => [x(i, s.values.length), y(v)]);
          if (!pts.length) return null;
          if (pts.length === 1) return <circle key={k} cx={pts[0][0] - 3} cy={pts[0][1]} r="2.8" fill={s.color} />;
          const line = smooth(pts);
          return (
            <g key={k}>
              <path d={`${line} L ${pts[pts.length - 1][0]},${H - bottom} L ${pts[0][0]},${H - bottom} Z`} fill={`url(#${gid}${k})`} />
              <path d={line} fill="none" stroke={s.color} strokeOpacity="0.25" strokeWidth="7" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
              <path d={line} fill="none" stroke={s.color} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            </g>
          );
        })}
      </svg>
      {/* 横轴刻度 */}
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, display: "flex", justifyContent: "space-between", fontSize: 11, opacity: 0.5 }}>
        <span>{Math.round(((n - 1) * intervalSec) / 60) || 1} 分钟前</span>
        <span>现在</span>
      </div>
      {/* 纵轴刻度 */}
      {!!series.length && <div style={{ position: "absolute", left: 4, top: 0, fontSize: 10.5, opacity: 0.65 }}>{formatValue ? formatValue(max) : `${max}${series[0]?.unit ?? ""}`}</div>}
      {hover !== null && (
        <>
          <div style={{ position: "absolute", top, bottom, left: `${hx}%`, width: 0, borderLeft: "1px dashed currentColor", opacity: 0.35, pointerEvents: "none" }} />
          {series.map((s, k) => {
            const v = valueAt(s, hover);
            if (v === undefined) return null;
            return (
              <div key={k} style={{
                position: "absolute", left: `calc(${hx}% - 5px)`, top: `calc(${(y(v) / H) * 100}% - 5px)`,
                width: 10, height: 10, borderRadius: "50%", background: "#fff",
                boxShadow: `0 0 0 3px ${s.color}, 0 0 10px ${s.color}`, pointerEvents: "none",
              }} />
            );
          })}
          <div className="trend-tip" style={{
            position: "absolute", top: 4, pointerEvents: "none", whiteSpace: "nowrap",
            ...(hx > 60 ? { right: `calc(${100 - hx}% + 12px)` } : { left: `calc(${hx}% + 12px)` }),
          }}>
            <div style={{ fontSize: 11, opacity: 0.6, marginBottom: 3 }}>{secsAgo ? `${secsAgo} 秒前` : "现在"}</div>
            {series.map((s, k) => {
              const v = valueAt(s, hover);
              return (
                <div key={k} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12 }}>
                  <span style={{ width: 8, height: 8, borderRadius: 2, background: s.color }} />
                  <span style={{ opacity: 0.75 }}>{s.label}</span>
                  <b style={{ marginLeft: "auto", paddingLeft: 10, fontVariantNumeric: "tabular-nums" }}>
                     {v === undefined ? "–" : formatValue ? formatValue(v) : `${v.toFixed(0)}${s.unit ?? ""}`}
                  </b>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

/** 记录每个应用最近 N 次的内存采样，供波浪图使用。 */
export function pushHistory(map: Map<string, number[]>, apps: AppMem[], max = 40) {
  for (const a of apps) {
    const arr = map.get(a.path) ?? [];
    arr.push(a.memory);
    if (arr.length > max) arr.shift();
    map.set(a.path, arr);
  }
}
