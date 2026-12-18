"use client";
import { useState } from "react";

type P = { x: number; y: number; label: string };

/** Single-series line chart with crosshair tooltip. One axis, recessive grid, 2px line. */
export default function LineChart({ data, fmtY, height = 220, yMax, ref100, ariaLabel }: {
  data: P[]; fmtY: (v: number) => string; height?: number; yMax?: number; ref100?: boolean; ariaLabel: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  if (data.length < 2) return <p className="text-muted text-sm">მონაცემები ჯერ არ არის.</p>;
  const W = 720, H = height, L = 52, R = 12, T = 12, B = 28;
  const xs = data.map((d) => d.x), x0 = Math.min(...xs), x1 = Math.max(...xs);
  const raw = Math.max(yMax ?? 0, Math.max(...data.map((d) => d.y)) * 1.05) || 1;
  const mag = 10 ** Math.floor(Math.log10(raw / 4)), step = [1, 1.5, 2, 2.5, 3, 4, 5, 7.5, 10].map((m) => m * mag).find((s) => s * 4 >= raw) ?? raw / 4;
  const top = step * 4;
  const sx = (x: number) => L + ((x - x0) / (x1 - x0 || 1)) * (W - L - R);
  const sy = (y: number) => T + (1 - Math.min(y, top) / top) * (H - T - B);
  const path = data.map((d, i) => `${i ? "L" : "M"}${sx(d.x).toFixed(1)},${sy(d.y).toFixed(1)}`).join("");
  const area = `${path}L${sx(x1)},${sy(0)}L${sx(x0)},${sy(0)}Z`;
  const ticks = [0, 1, 2, 3, 4].map((i) => (i * top) / 4);
  const xt = [0, Math.floor((data.length - 1) / 2), data.length - 1];
  const h = hover != null ? data[hover] : null;
  const move = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    let best = 0;
    data.forEach((d, i) => { if (Math.abs(sx(d.x) - px) < Math.abs(sx(data[best].x) - px)) best = i; });
    setHover(best);
  };
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto touch-none" role="img" aria-label={ariaLabel}
        onPointerMove={move} onPointerLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={sy(t)} y2={sy(t)} stroke="#efe6d8" />
            <text x={L - 8} y={sy(t) + 4} textAnchor="end" fontSize="11" fill="#5f6067">{fmtY(t)}</text>
          </g>
        ))}
        {ref100 && top > 1 && <line x1={L} x2={W - R} y1={sy(1)} y2={sy(1)} stroke="#5f6067" strokeDasharray="4 4" />}
        {xt.map((i) => <text key={i} x={sx(data[i].x)} y={H - 8} fontSize="11" fill="#5f6067" textAnchor={i === 0 ? "start" : i === data.length - 1 ? "end" : "middle"}>{data[i].label}</text>)}
        <path d={area} fill="#F15B12" opacity="0.08" />
        <path d={path} fill="none" stroke="#F15B12" strokeWidth="2" strokeLinejoin="round" />
        {h && <>
          <line x1={sx(h.x)} x2={sx(h.x)} y1={T} y2={H - B} stroke="#191a1c" strokeOpacity="0.25" />
          <circle cx={sx(h.x)} cy={sy(h.y)} r="5" fill="#F15B12" stroke="#fff" strokeWidth="2" />
        </>}
      </svg>
      {h && hover != null && (
        <div className="pointer-events-none absolute top-0 rounded-lg bg-ink text-white text-xs px-2.5 py-1.5 shadow-lg whitespace-nowrap"
          style={{ left: `${(sx(h.x) / W) * 100}%`, transform: `translateX(${hover > data.length / 2 ? "-105%" : "5%"})` }}>
          <span className="opacity-70">{h.label}</span> · <b className="tabular">{fmtY(h.y)}</b>
        </div>
      )}
    </div>
  );
}
