"use client";
import { useState } from "react";

export const SERIES_COLORS = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac"];
type S = { name: string; color: string; values: number[] };

/** Multi-series line chart (0–100 relative interest) with a shared crosshair tooltip. */
export default function MultiLineChart({ labels, series, ariaLabel }: { labels: string[]; series: S[]; ariaLabel: string }) {
  const [hover, setHover] = useState<number | null>(null);
  if (labels.length < 2) return <p className="text-muted text-sm">მონაცემები ჯერ არ არის.</p>;
  const W = 720, H = 260, L = 40, R = 12, T = 12, B = 28, n = labels.length;
  const sx = (i: number) => L + (i / (n - 1)) * (W - L - R);
  const sy = (v: number) => T + (1 - v / 100) * (H - T - B);
  const xt = [0, Math.floor((n - 1) / 2), n - 1];
  const move = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    setHover(Math.max(0, Math.min(n - 1, Math.round(((px - L) / (W - L - R)) * (n - 1)))));
  };
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto touch-none" role="img" aria-label={ariaLabel} onPointerMove={move} onPointerLeave={() => setHover(null)}>
        {[0, 25, 50, 75, 100].map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={sy(t)} y2={sy(t)} stroke="#efe6d8" />
            <text x={L - 8} y={sy(t) + 4} textAnchor="end" fontSize="11" fill="#5f6067">{t}</text>
          </g>
        ))}
        {xt.map((i) => <text key={i} x={sx(i)} y={H - 8} fontSize="11" fill="#5f6067" textAnchor={i === 0 ? "start" : i === n - 1 ? "end" : "middle"}>{labels[i]}</text>)}
        {series.map((s) => (
          <path key={s.name} d={s.values.map((v, i) => `${i ? "L" : "M"}${sx(i).toFixed(1)},${sy(v).toFixed(1)}`).join("")} fill="none" stroke={s.color} strokeWidth="2" strokeLinejoin="round" />
        ))}
        {hover != null && <>
          <line x1={sx(hover)} x2={sx(hover)} y1={T} y2={H - B} stroke="#191a1c" strokeOpacity="0.25" />
          {series.map((s) => <circle key={s.name} cx={sx(hover)} cy={sy(s.values[hover])} r="4.5" fill={s.color} stroke="#fff" strokeWidth="2" />)}
        </>}
      </svg>
      {hover != null && (
        <div className="pointer-events-none absolute top-0 rounded-lg bg-ink text-white text-xs px-2.5 py-1.5 shadow-lg whitespace-nowrap"
          style={{ left: `${(sx(hover) / W) * 100}%`, transform: `translateX(${hover > n / 2 ? "-105%" : "5%"})` }}>
          <div className="opacity-70 mb-0.5">{labels[hover]}</div>
          {series.map((s) => <div key={s.name} className="flex items-center gap-1.5"><span className="inline-block w-2 h-2 rounded-full" style={{ background: s.color }} />{s.name} <b className="tabular ml-auto pl-2">{s.values[hover]}</b></div>)}
        </div>
      )}
      <div className="flex flex-wrap gap-x-4 gap-y-1 mt-3 text-sm">
        {series.map((s) => <span key={s.name} className="inline-flex items-center gap-1.5"><span className="inline-block w-3 h-[3px] rounded" style={{ background: s.color }} />{s.name}</span>)}
      </div>
    </div>
  );
}
