import { handle } from "@/lib/route";
import { auth, range } from "@/lib/my";
import { analytics, ymd } from "@/lib/google";
import { getVideos } from "@/lib/youtube";

const TOTALS = "views,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,subscribersGained,subscribersLost,likes,comments,shares";

export async function GET(req: Request) {
  return handle(async () => {
    const { session, token } = await auth(req);
    const r = range(req);
    const s = ymd(r.start), e = ymd(r.end);
    const [[totals], [prev], daily, traffic, top] = await Promise.all([
      analytics(token, { startDate: s, endDate: e, metrics: TOTALS }),
      analytics(token, { startDate: ymd(r.prevStart), endDate: ymd(r.prevEnd), metrics: TOTALS }),
      analytics(token, { startDate: s, endDate: e, dimensions: "day", metrics: "views,estimatedMinutesWatched,subscribersGained,subscribersLost", sort: "day" }),
      analytics(token, { startDate: s, endDate: e, dimensions: "insightTrafficSourceType", metrics: "views,estimatedMinutesWatched", sort: "-views" }),
      analytics(token, { startDate: s, endDate: e, dimensions: "video", metrics: "views,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,subscribersGained", sort: "-views", maxResults: 25 }),
    ]);
    const meta = new Map((await getVideos(top.map((t) => String(t.video)))).map((v) => [v.id, v]));
    return {
      channel: { id: session.channelId, title: session.title, thumbnail: session.thumbnail },
      range: { days: r.days, start: s, end: e },
      totals: totals ?? {},
      prev: prev ?? {},
      daily,
      traffic,
      videos: top.map((t) => {
        const m = meta.get(String(t.video));
        return { ...t, id: t.video, title: m?.title ?? t.video, thumbnail: m?.thumbnail ?? "", duration: m?.duration ?? 0, publishedAt: m?.publishedAt ?? "" };
      }),
    };
  });
}
