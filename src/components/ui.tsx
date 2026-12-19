"use client";
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import Icon from "./Icon";
import { rate, type Rating, type Tone } from "@/lib/rate";

export function PageHead({ kicker, title, children }: { kicker: string; title: string; children?: ReactNode }) {
  return (
    <section className="bg-gradient-to-b from-cream to-white border-b border-line/60">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 pt-12 pb-10">
        <p className="text-sm font-semibold text-brand-deep uppercase tracking-wider">{kicker}</p>
        <h1 className="font-caps text-3xl sm:text-[44px] leading-tight mt-2">{title}</h1>
        {children && <div className="mt-3 max-w-2xl text-muted text-lg leading-relaxed">{children}</div>}
      </div>
    </section>
  );
}

export function SearchForm({ placeholder, value, onChange, onSubmit, loading, extra, button = "ანალიზი" }: {
  placeholder: string; value: string; onChange: (v: string) => void; onSubmit: (q: string) => void; loading?: boolean; extra?: ReactNode; button?: string;
}) {
  const submit = (e: FormEvent) => { e.preventDefault(); if (value.trim()) onSubmit(value.trim()); };
  return (
    <form onSubmit={submit} className="flex flex-col sm:flex-row gap-3 mt-6 max-w-3xl">
      <input className="input flex-1" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
      {extra}
      <button className="btn-primary" disabled={loading}>{loading ? "იტვირთება…" : button}<Icon name="arrow" className="w-4 h-4" /></button>
    </form>
  );
}

export function useApi<T>() {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const run = useCallback(async (url: string) => {
    setLoading(true); setError(null);
    try {
      const res = await fetch(url);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "შეცდომა");
      setData(json as T);
    } catch (e) {
      setError(e instanceof Error ? e.message : "შეცდომა"); setData(null);
    } finally { setLoading(false); }
  }, []);
  return { data, error, loading, run };
}

export function ErrorBox({ message }: { message: string }) {
  return <div role="alert" className="mt-6 rounded-xl border border-bad/30 bg-red-50 text-bad px-4 py-3 flex gap-2 items-start"><Icon name="warn" className="w-5 h-5 mt-0.5 shrink-0" />{message}</div>;
}

export function Loading() {
  return (
    <div className="mt-8 grid gap-4" aria-busy>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-28" />)}</div>
      <div className="skeleton h-72" />
    </div>
  );
}

const TONE: Record<Tone, { bar: string; bg: string; text: string; chip: string; icon: "check" | "x" | "warn" | null }> = {
  good: { bar: "#15803d", bg: "!bg-green-50/70 !border-green-200", text: "text-good", chip: "bg-green-100 text-good", icon: "check" },
  bad: { bar: "#b91c1c", bg: "!bg-red-50/70 !border-red-200", text: "text-bad", chip: "bg-red-100 text-bad", icon: "x" },
  warn: { bar: "#b45309", bg: "!bg-amber-50/70 !border-amber-200", text: "text-warn", chip: "bg-amber-100 text-warn", icon: "warn" },
  neutral: { bar: "#d9d3c8", bg: "", text: "text-ink", chip: "bg-paper text-muted border border-line", icon: null },
};
export const toneText = (t: Tone) => (t === "neutral" ? "" : TONE[t].text);
export const toneBar = (t: Tone) => TONE[t].bar;

/** Pill with icon + word, so meaning never depends on color alone. */
export function Badge({ rating }: { rating: Rating }) {
  if (!rating.label) return null;
  const t = TONE[rating.tone];
  return (
    <span title={rating.rule} className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${t.chip}`}>
      {t.icon && <Icon name={t.icon} className="w-3.5 h-3.5" />}{rating.label}
    </span>
  );
}

/** Change vs previous period as a small colored arrow pill. */
export function Trend({ now, before }: { now: number; before: number }) {
  if (!before) return null;
  const c = (now - before) / before, rt = rate.change(now, before), t = TONE[rt.tone];
  const flat = rt.tone === "neutral";
  return (
    <span className="inline-flex items-center gap-1.5 flex-wrap">
      <span title={rt.rule} className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-bold tabular ${t.chip}`}>{flat ? "→" : c > 0 ? "▲" : "▼"} {Math.abs(c * 100).toFixed(0)}%</span>
      <span className="text-muted">წინა პერიოდთან</span>
    </span>
  );
}

export function Legend() {
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted">
      <Badge rating={{ tone: "good", label: "კარგი", rule: "" }} />
      <Badge rating={{ tone: "bad", label: "გასაუმჯობესებელი", rule: "" }} />
      <Badge rating={{ tone: "neutral", label: "ნეიტრალური", rule: "" }} />
      <span>ზღვრები სახელმძღვანელოა, არა YouTube-ის ოფიციალური წესი (მიუთითე კურსორი ბეჯზე).</span>
    </p>
  );
}

export function Stat({ label, value, hint, accent, rating, meter }: {
  label: ReactNode; value: ReactNode; hint?: ReactNode; accent?: boolean; rating?: Rating; meter?: { value: number; max: number };
}) {
  const t = rating ? TONE[rating.tone] : null;
  const tinted = t && rating!.tone !== "neutral";
  return (
    <div className={`card p-5 relative overflow-hidden ${tinted ? t.bg : accent ? "!bg-brand-soft !border-brand-tint/70" : ""}`}>
      {t && <span aria-hidden className="absolute inset-x-0 top-0 h-[3px]" style={{ background: t.bar }} />}
      <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1.5 min-h-[22px]">
        <p className="text-sm text-muted">{label}</p>
        {rating && <Badge rating={rating} />}
      </div>
      <p className={`text-2xl sm:text-3xl font-bold mt-1 tabular ${tinted ? t.text : ""}`}>{value}</p>
      {meter && <div className="mt-2"><Bar value={meter.value} max={meter.max} color={t ? t.bar : undefined} /></div>}
      {hint && <p className="text-[13px] text-muted mt-1.5 leading-snug">{hint}</p>}
    </div>
  );
}

/** vidIQ-style 5 score bands: red, orange, yellow, lime, green. */
export const BANDS = [
  { max: 19, color: "#dc2626", label: "ძალიან დაბალი" },
  { max: 39, color: "#ea7a10", label: "დაბალი" },
  { max: 59, color: "#d4a20a", label: "საშუალო" },
  { max: 79, color: "#65a30d", label: "მაღალი" },
  { max: 100, color: "#15803d", label: "ძალიან მაღალი" },
];
export function band(v: number, invert = false) { const x = invert ? 100 - v : v; return BANDS.find((b) => x <= b.max) ?? BANDS[4]; }
export function scoreColor(s: number) { return band(s).color; }

/** Five colored segments with a marker showing where the score sits. */
export function BandScale({ value, invert = false }: { value: number; invert?: boolean }) {
  const pos = Math.min(100, Math.max(0, value));
  const order = invert ? [...BANDS].reverse() : BANDS;
  return (
    <div className="relative mt-3" role="img" aria-label={`${value} / 100`}>
      <div className="flex gap-1">{order.map((b) => <span key={b.max} className="h-2 flex-1 first:rounded-l-full last:rounded-r-full" style={{ background: b.color, opacity: 0.85 }} />)}</div>
      <span className="absolute -top-1 w-1.5 h-4 rounded bg-ink border border-white" style={{ left: `calc(${pos}% - 3px)` }} />
    </div>
  );
}

/** High / Medium / Low pill for a 0-100 value (invert: high is bad, e.g. competition). */
export function LevelPill({ value, invert = false }: { value: number; invert?: boolean }) {
  const lvl = value >= 67 ? 2 : value >= 34 ? 1 : 0;
  const words = ["დაბალი", "საშუალო", "მაღალი"];
  const good = invert ? lvl === 0 : lvl === 2, bad = invert ? lvl === 2 : lvl === 0;
  const tone: Tone = good ? "good" : bad ? "bad" : "neutral";
  return <Badge rating={{ tone, label: words[lvl], rule: invert ? "მაღალი კონკურენცია = რთული შესვლა" : "" }} />;
}

/** One of the three headline numbers at the top of a report. */
export function Headline({ label, value, note, children }: { label: string; value: number; note?: ReactNode; children?: ReactNode }) {
  return (
    <div className="p-5 sm:p-6">
      <p className="text-sm font-semibold text-muted">{label}</p>
      {children}
      {note && <div className="mt-2 text-[13px] text-muted leading-snug">{note}</div>}
    </div>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { id: T; label: string; count?: number }[]; value: T; onChange: (t: T) => void }) {
  return (
    <div role="tablist" className="flex gap-1 overflow-x-auto border-b border-line">
      {tabs.map((t) => (
        <button key={t.id} role="tab" aria-selected={value === t.id} onClick={() => onChange(t.id)}
          className={`px-4 py-3 text-[15px] font-semibold whitespace-nowrap border-b-[3px] -mb-px ${value === t.id ? "border-brand text-ink" : "border-transparent text-muted hover:text-ink"}`}>
          {t.label}{t.count != null && <span className="ml-1.5 text-xs rounded-full bg-paper border border-line px-1.5 py-0.5 text-muted">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

/** A titled group of stat cards, like vidIQ's Views / Engagement blocks. */
export function Group({ title, hint, children, cols = 4, start = false }: { title: string; hint?: string; children: ReactNode; cols?: 2 | 3 | 4; start?: boolean }) {
  const grid = cols === 2 ? "grid-cols-2" : cols === 3 ? "grid-cols-2 lg:grid-cols-3" : "grid-cols-2 lg:grid-cols-4";
  return (
    <section>
      <div className="flex items-baseline gap-3 mb-3"><h2 className="font-caps text-lg">{title}</h2>{hint && <p className="text-sm text-muted">{hint}</p>}</div>
      <div className={`grid ${grid} gap-4 ${start ? "items-start" : ""}`}>{children}</div>
    </section>
  );
}

export function ScoreRing({ value, label, size = 132, invert = false }: { value: number; label: string; size?: number; invert?: boolean }) {
  const r = 52, c = 2 * Math.PI * r, b = band(value, invert);
  return (
    <div className="flex flex-col items-center">
      <svg width={size} height={size} viewBox="0 0 120 120" role="img" aria-label={`${label}: ${value}`}>
        <circle cx="60" cy="60" r={r} stroke="#f0e6d8" strokeWidth="10" fill="none" />
        <circle cx="60" cy="60" r={r} stroke={b.color} strokeWidth="10" fill="none" strokeLinecap="round"
          strokeDasharray={`${(value / 100) * c} ${c}`} transform="rotate(-90 60 60)" />
        <text x="60" y="68" textAnchor="middle" fontSize="30" fontWeight="700" fill="#191a1c">{value}</text>
      </svg>
      <p className="text-sm font-semibold text-muted mt-1">{label}</p>
    </div>
  );
}

export function Bar({ value, max = 100, color = "#f15b12" }: { value: number; max?: number; color?: string }) {
  return <div className="h-2 rounded-full bg-[#f0e6d8] overflow-hidden"><div className="h-full rounded-full" style={{ width: `${Math.min(100, (value / max) * 100)}%`, background: color }} /></div>;
}

export function CheckRow({ ok, label, detail, lesson }: { ok: boolean | "warn"; label: string; detail: string; lesson?: string }) {
  const cls = ok === true ? "bg-green-50 text-good" : ok === "warn" ? "bg-amber-50 text-warn" : "bg-red-50 text-bad";
  return (
    <li className="flex gap-3 py-3 border-b border-line/60 last:border-0">
      <span className={`w-8 h-8 shrink-0 rounded-full grid place-items-center ${cls}`}><Icon name={ok === true ? "check" : ok === "warn" ? "warn" : "x"} className="w-4 h-4" /></span>
      <div className="min-w-0">
        <p className="font-semibold">{label}</p>
        <p className="text-[15px] text-muted leading-relaxed">{detail}</p>
      </div>
    </li>
  );
}

export function CopyButton({ text, label = "კოპირება" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className="chip hover:border-brand hover:text-brand-deep" onClick={async () => { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1500); }}>
      <Icon name={done ? "check" : "copy"} className="w-4 h-4" />{done ? "დაკოპირდა" : label}
    </button>
  );
}

export function Section({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="card p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3 mb-4"><h2 className="font-caps text-xl">{title}</h2>{right}</div>
      {children}
    </section>
  );
}

export const REGIONS = [
  { code: "GE", label: "საქართველო", lang: "ka" },
  { code: "US", label: "აშშ", lang: "en" },
  { code: "GB", label: "დიდი ბრიტანეთი", lang: "en" },
  { code: "DE", label: "გერმანია", lang: "de" },
  { code: "UA", label: "უკრაინა", lang: "uk" },
  { code: "TR", label: "თურქეთი", lang: "tr" },
  { code: "RU", label: "რუსეთი", lang: "ru" },
];

/** Search regions plus "all countries" (no regionCode sent to YouTube, English suggestions). */
export const REGIONS_GLOBAL = [{ code: "ALL", label: "გლობალი (ყველა ქვეყანა)", lang: "en" }, ...REGIONS];

export function RegionSelect({ value, onChange, global = false }: { value: string; onChange: (v: string) => void; global?: boolean }) {
  return (
    <select className="input sm:!w-56" value={value} onChange={(e) => onChange(e.target.value)} aria-label="ქვეყანა">
      {(global ? REGIONS_GLOBAL : REGIONS).map((r) => <option key={r.code} value={r.code}>{r.label}</option>)}
    </select>
  );
}

/** Runs once on first load with the page's query string (shareable links). */
export function useOnLoad(onLoad: (params: URLSearchParams) => void) {
  const first = useRef(onLoad);
  useEffect(() => {
    first.current(new URLSearchParams(window.location.search));
  }, []);
}

/** Keeps the address bar in sync with the current search, so the link can be shared. */
export function syncUrl(params: Record<string, string>) {
  const url = new URL(window.location.href);
  for (const [k, v] of Object.entries(params)) {
    if (v) url.searchParams.set(k, v);
    else url.searchParams.delete(k);
  }
  window.history.replaceState(null, "", url);
}

export function VideoThumb({ id, src, title, duration }: { id: string; src: string; title: string; duration?: string }) {
  return (
    <a href={`https://www.youtube.com/watch?v=${id}`} target="_blank" rel="noreferrer" className="relative block shrink-0 w-40 sm:w-44 aspect-video rounded-xl overflow-hidden bg-paper">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={title} loading="lazy" className="w-full h-full object-cover" />
      {duration && <span className="absolute right-1.5 bottom-1.5 text-xs font-semibold bg-black/80 text-white rounded px-1.5 py-0.5 tabular">{duration}</span>}
    </a>
  );
}
