import { bad, handle, param } from "@/lib/route";
import { suggestions } from "@/lib/youtube";
import { trendingNow, trendsReport } from "@/lib/trends";

/** "Ideas" assistant: what is rising and trending right now around a topic. No LLM involved, only live data. */
export async function GET(req: Request) {
  return handle(async () => {
    const q = param(req, "q", 100);
    if (!q) bad("ჩაწერე თემა.");
    const geo = param(req, "geo", 2).toUpperCase();
    const hl = /[\u10A0-\u10FF]/.test(q) ? "ka" : "en";
    const gl = geo || "US";
    const [sugg, now, risingYt, risingWeb] = await Promise.all([
      Promise.all([suggestions(q, hl, gl), suggestions(q + " ", hl, gl)]).then(([a, b]) => [...new Set([...a, ...b])].filter((s) => s.toLowerCase() !== q.toLowerCase()).slice(0, 14)).catch(() => []),
      trendingNow(geo).catch(() => []),
      trendsReport({ keywords: [q], geo, time: "today 3-m", prop: "youtube" }).catch(() => null),
      trendsReport({ keywords: [q], geo, time: "today 3-m", prop: "" }).catch(() => null),
    ]);
    const tokens = q.toLowerCase().split(/\s+/).filter((t) => t.length >= 3);
    const rising = new Map<string, { q: string; label: string; source: "YouTube" | "Google" }>();
    for (const [src, rep] of [["YouTube", risingYt], ["Google", risingWeb]] as const) for (const r of rep?.related.rising ?? []) if (!rising.has(r.q.toLowerCase())) rising.set(r.q.toLowerCase(), { ...r, source: src });
    return {
      topic: q,
      rising: [...rising.values()].slice(0, 16),
      suggestions: sugg,
      matches: now.filter((n) => tokens.some((t) => n.title.toLowerCase().includes(t))),
      trendingNow: now.slice(0, 15),
      trendsAvailable: !!(risingYt || risingWeb),
    };
  });
}
