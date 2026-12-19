import "server-only";
import { YtError } from "./youtube";

// Google Trends has no public API (the official one is an invite-only alpha), so this talks to the
// same endpoints the Trends website uses. They are unofficial and Google may rate-limit them.
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
const BASE = "https://trends.google.com/trends/api";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

let jar = { cookie: "", at: 0 };
async function cookie() {
  if (jar.cookie && Date.now() - jar.at < 25 * 60_000) return jar.cookie;
  const r = await fetch("https://trends.google.com/trends/explore?hl=en-US", { headers: { "User-Agent": UA, "Accept-Language": "en-US,en;q=0.9" }, cache: "no-store" }).catch(() => null);
  const set = r?.headers.getSetCookie?.() ?? [];
  jar = { cookie: set.map((c) => c.split(";")[0]).join("; "), at: Date.now() };
  return jar.cookie;
}

async function tget<T>(path: string, params: Record<string, string>): Promise<T> {
  const url = `${BASE}/${path}?${new URLSearchParams(params)}`;
  for (let attempt = 0; attempt < 2; attempt++) {
    const r = await fetch(url, { headers: { "User-Agent": UA, "Accept-Language": "en-US,en;q=0.9", Cookie: await cookie(), Referer: "https://trends.google.com/trends/explore" }, cache: "no-store" });
    if (r.status === 429) {
      jar = { cookie: "", at: 0 };
      if (attempt === 0) { await sleep(900); continue; }
      throw new YtError("Google Trends-მა დროებით შეზღუდა მოთხოვნები. სცადე 1–2 წუთში ან გახსენი პირდაპირ Google Trends-ში (ღილაკი ქვემოთ).", 429);
    }
    if (!r.ok) throw new YtError(`Google Trends-მა შეცდომა დააბრუნა (${r.status}).`, 502);
    const text = (await r.text()).replace(/^\)\]\}',?\s*/, "");
    try { return JSON.parse(text) as T; } catch { throw new YtError("Google Trends-ის პასუხი ვერ წავიკითხე.", 502); }
  }
  throw new YtError("Google Trends მიუწვდომელია.", 502);
}

type Widget = { id: string; token: string; request: unknown };
export type TrendsQuery = { keywords: string[]; geo: string; time: string; prop: "" | "youtube" };
export type TrendsReport = {
  keywords: string[];
  series: { t: string; v: number[] }[];
  regions: { name: string; value: number }[];
  related: { top: { q: string; v: number }[]; rising: { q: string; label: string }[] };
  link: string;
};

const cache = new Map<string, { at: number; data: unknown }>();
async function cached<T>(key: string, ttl: number, fn: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttl) return hit.data as T;
  const data = await fn();
  cache.set(key, { at: Date.now(), data });
  if (cache.size > 300) cache.delete(cache.keys().next().value as string);
  return data;
}

export function trendsLink(q: TrendsQuery) {
  const p = new URLSearchParams({ q: q.keywords.join(","), date: q.time });
  if (q.geo) p.set("geo", q.geo);
  if (q.prop) p.set("gprop", q.prop);
  return `https://trends.google.com/trends/explore?${p}`;
}

export function trendsReport(q: TrendsQuery): Promise<TrendsReport> {
  return cached(`r:${JSON.stringify(q)}`, 3 * 3600_000, async () => {
    const common = { hl: "en-US", tz: "-240" };
    const req = { comparisonItem: q.keywords.map((keyword) => ({ keyword, geo: q.geo, time: q.time })), category: 0, property: q.prop };
    const ex = await tget<{ widgets: Widget[] }>("explore", { ...common, req: JSON.stringify(req) });
    const ts = ex.widgets.find((w) => w.id === "TIMESERIES");
    if (!ts) throw new YtError("Google Trends-მა ამ ფრაზაზე მონაცემები არ დააბრუნა.", 404);
    const multi = await tget<{ default: { timelineData: { time: string; value: number[] }[] } }>("widgetdata/multiline", { ...common, req: JSON.stringify(ts.request), token: ts.token });
    const series = multi.default.timelineData.map((d) => ({ t: new Date(+d.time * 1000).toISOString().slice(0, 10), v: d.value }));
    if (!series.length || series.every((s) => s.v.every((x) => x === 0))) throw new YtError("ამ ფრაზაზე Google-ს საკმარისი მონაცემი არ აქვს (ძიება ძალიან იშვიათია). სცადე „გლობალი“ ან ინგლისური ფრაზა.", 404);

    const geoW = ex.widgets.find((w) => w.id.startsWith("GEO_MAP"));
    const relW = ex.widgets.find((w) => w.id.startsWith("RELATED_QUERIES"));
    const [geoR, relR] = await Promise.all([
      geoW ? tget<{ default: { geoMapData: { geoName: string; value: number[] }[] } }>("widgetdata/comparedgeo", { ...common, req: JSON.stringify(geoW.request), token: geoW.token }).catch(() => null) : null,
      relW ? tget<{ default: { rankedList: { rankedKeyword: { query: string; value: number; formattedValue: string }[] }[] } }>("widgetdata/relatedsearches", { ...common, req: JSON.stringify(relW.request), token: relW.token }).catch(() => null) : null,
    ]);
    const lists = relR?.default.rankedList ?? [];
    return {
      keywords: q.keywords,
      series,
      regions: (geoR?.default.geoMapData ?? []).map((g) => ({ name: g.geoName, value: g.value[0] ?? 0 })).filter((g) => g.value > 0).sort((a, b) => b.value - a.value).slice(0, 12),
      related: {
        top: (lists[0]?.rankedKeyword ?? []).slice(0, 15).map((k) => ({ q: k.query, v: k.value })),
        rising: (lists[1]?.rankedKeyword ?? []).slice(0, 15).map((k) => ({ q: k.query, label: k.formattedValue })),
      },
      link: trendsLink(q),
    };
  });
}

const decode = (s: string) => s.replace(/<!\[CDATA\[|\]\]>/g, "").replace(/&amp;/g, "&").replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim();

/** "Trending now": the public daily trending-searches RSS feed. */
export function trendingNow(geo: string): Promise<{ title: string; traffic: string }[]> {
  const g = geo || "US";
  return cached(`n:${g}`, 30 * 60_000, async () => {
    const r = await fetch(`https://trends.google.com/trending/rss?geo=${encodeURIComponent(g)}`, { headers: { "User-Agent": UA }, cache: "no-store" });
    if (!r.ok) throw new YtError("„ახლა ტრენდშია“ სია ვერ ჩაიტვირთა.", 502);
    const xml = await r.text();
    return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, 25).map((m) => ({
      title: decode(/<title>([\s\S]*?)<\/title>/.exec(m[1])?.[1] ?? ""),
      traffic: decode(/<ht:approx_traffic>([\s\S]*?)<\/ht:approx_traffic>/.exec(m[1])?.[1] ?? ""),
    })).filter((x) => x.title);
  });
}
