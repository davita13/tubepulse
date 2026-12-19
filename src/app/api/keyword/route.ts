import { bad, handle, param } from "@/lib/route";
import { getChannels, getVideos, searchVideoIds, suggestions } from "@/lib/youtube";
import { engagementRate, scoreKeyword, viewsPerDay } from "@/lib/analysis";

export async function GET(req: Request) {
  return handle(async () => {
    const q = param(req, "q", 100);
    if (!q) bad("ჩაწერეთ საკვანძო სიტყვა.");
    const rawRegion = param(req, "region", 3);
    const isGlobal = rawRegion === "ALL";
    const region = isGlobal ? undefined : rawRegion || undefined;
    const lang = param(req, "lang", 5) || undefined;

    const [{ ids, totalResults }, sugg, sugg2] = await Promise.all([
      searchVideoIds(q, { regionCode: region, relevanceLanguage: isGlobal ? undefined : lang, max: 25 }),
      suggestions(q, lang || "ka", region || (isGlobal ? "US" : "GE")),
      suggestions(q + " ", lang || "ka", region || (isGlobal ? "US" : "GE")),
    ]);
    const videos = await getVideos(ids);
    const channels = new Map((await getChannels(videos.map((v) => v.channelId))).map((c) => [c.id, c]));
    const related = [...new Set([...sugg, ...sugg2])].filter((s) => s.toLowerCase() !== q.toLowerCase()).slice(0, 20);
    const report = scoreKeyword(q, videos, channels, totalResults, sugg.length);

    const tagCount = new Map<string, number>();
    for (const v of videos) for (const t of v.tags) {
      const k = t.toLowerCase();
      tagCount.set(k, (tagCount.get(k) ?? 0) + 1);
    }
    const topTags = [...tagCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 30).map(([tag, count]) => ({ tag, count }));

    return {
      report,
      related,
      topTags,
      videos: videos.slice(0, 20).map((v) => ({
        id: v.id,
        title: v.title,
        thumbnail: v.thumbnail,
        channelId: v.channelId,
        channelTitle: v.channelTitle,
        subscribers: channels.get(v.channelId)?.subscribers ?? 0,
        views: v.views,
        viewsPerDay: Math.round(viewsPerDay(v)),
        engagement: +engagementRate(v).toFixed(2),
        publishedAt: v.publishedAt,
        duration: v.duration,
      })),
    };
  });
}
