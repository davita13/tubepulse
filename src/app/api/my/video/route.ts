import { bad, handle, param } from "@/lib/route";
import { auth } from "@/lib/my";
import { analytics, ymd } from "@/lib/google";
import { extractVideoId, getVideos } from "@/lib/youtube";

export async function GET(req: Request) {
  return handle(async () => {
    const { session, token } = await auth(req);
    const id = extractVideoId(param(req, "id", 300));
    if (!id) bad("ვიდეოს ID არასწორია.");
    const [v] = await getVideos([id]);
    if (!v) bad("ვიდეო ვერ მოიძებნა.");
    if (v.channelId !== session.channelId) bad("ეს ვიდეო თქვენს არხს არ ეკუთვნის.");
    const s = v.publishedAt.slice(0, 10), e = ymd(new Date());
    const f = `video==${id}`;
    const [[totals], curve, traffic] = await Promise.all([
      analytics(token, { startDate: s, endDate: e, filters: f, metrics: "views,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,subscribersGained,likes,comments,shares" }),
      analytics(token, { startDate: s, endDate: e, filters: `${f};audienceType==ORGANIC`, dimensions: "elapsedVideoTimeRatio", metrics: "audienceWatchRatio,relativeRetentionPerformance" }).catch(() => []),
      analytics(token, { startDate: s, endDate: e, filters: f, dimensions: "insightTrafficSourceType", metrics: "views,estimatedMinutesWatched,averageViewDuration", sort: "-views" }),
    ]);
    const curveAll = curve.length ? curve : await analytics(token, { startDate: s, endDate: e, filters: f, dimensions: "elapsedVideoTimeRatio", metrics: "audienceWatchRatio,relativeRetentionPerformance" }).catch(() => []);
    const points = curveAll.map((p) => ({ t: +p.elapsedVideoTimeRatio, watch: +p.audienceWatchRatio, rel: +p.relativeRetentionPerformance }));
    // Biggest drops (where viewers leave), ignoring the very last 3%.
    const drops = points.slice(1).map((p, i) => ({ t: p.t, drop: points[i].watch - p.watch, sec: Math.round(p.t * v.duration) }))
      .filter((d) => d.t < 0.97).sort((a, b) => b.drop - a.drop).slice(0, 3);
    const at = (sec: number) => {
      if (!points.length || !v.duration) return null;
      const target = Math.min(1, sec / v.duration);
      return points.reduce((b, p) => (Math.abs(p.t - target) < Math.abs(b.t - target) ? p : b)).watch;
    };
    return {
      video: { id: v.id, title: v.title, thumbnail: v.thumbnail, duration: v.duration, publishedAt: v.publishedAt, views: v.views },
      totals: totals ?? {},
      points,
      drops,
      hook: { s15: at(15), s30: at(30) },
      relAvg: points.length ? points.reduce((a, p) => a + p.rel, 0) / points.length : null,
      traffic,
    };
  });
}
