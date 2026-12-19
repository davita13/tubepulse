import { OUTLIER_X } from "@/lib/rate";
import { bad, handle, param } from "@/lib/route";
import { getChannels, getUploads, getVideos, searchVideoIds, suggestions } from "@/lib/youtube";
import { median, nicheAuto, scoreKeyword } from "@/lib/analysis";
import type { Channel } from "@/lib/youtube";

export async function GET(req: Request) {
  return handle(async () => {
    const topics = param(req, "topics", 400).split(/[,\n]/).map((s) => s.trim()).filter(Boolean).slice(0, 5);
    if (!topics.length) bad("ჩაწერეთ მინიმუმ ერთი თემა.");
    const rawRegion = param(req, "region", 3);
    const isGlobal = rawRegion === "ALL";
    const region = isGlobal ? undefined : rawRegion || undefined;
    const lang = param(req, "lang", 5) || undefined;

    const perTopic = await Promise.all(
      topics.map(async (t) => {
        const [{ ids, totalResults }, sugg] = await Promise.all([
          searchVideoIds(t, { regionCode: region, relevanceLanguage: isGlobal ? undefined : lang, max: 20 }),
          suggestions(t, lang || "ka", region || (isGlobal ? "US" : "GE")),
        ]);
        const videos = await getVideos(ids);
        return { topic: t, videos, totalResults, sugg: sugg.length };
      }),
    );
    const allVideos = perTopic.flatMap((p) => p.videos);
    const channelList = await getChannels(allVideos.map((v) => v.channelId));
    const channels = new Map<string, Channel>(channelList.map((c) => [c.id, c]));
    const scores = perTopic.map((p) => ({ topic: p.topic, ...scoreKeyword(p.topic, p.videos, channels, p.totalResults, p.sugg) }));

    // Channel landscape: views that each channel collects within the niche results.
    const viewsByChannel = new Map<string, number>();
    for (const v of allVideos) viewsByChannel.set(v.channelId, (viewsByChannel.get(v.channelId) ?? 0) + v.views);
    const ranked = [...viewsByChannel.entries()].sort((a, b) => b[1] - a[1]);
    const totalViews = ranked.reduce((s, [, n]) => s + n, 0) || 1;
    const top3Share = ranked.slice(0, 3).reduce((s, [, n]) => s + n, 0) / totalViews;
    const topChannels = ranked.slice(0, 10).map(([id]) => channels.get(id)).filter(Boolean) as Channel[];

    // Outlier check on the 8 biggest channels in the niche (50x+ rule).
    const checked = await Promise.all(
      topChannels.slice(0, 8).map(async (c) => {
        const ups = c.uploadsPlaylist ? await getUploads(c.uploadsPlaylist, 30) : [];
        const med = median(ups.map((v) => v.views)) || 1;
        const best = ups.reduce((b, v) => (v.views > (b?.views ?? 0) ? v : b), ups[0]);
        return { id: c.id, title: c.title, subscribers: c.subscribers, thumbnail: c.thumbnail, median: Math.round(med), best: best ? { id: best.id, title: best.title, views: best.views, ratio: +(best.views / med).toFixed(1) } : null };
      }),
    );
    const outlierShare = checked.length ? checked.filter((c) => (c.best?.ratio ?? 0) >= OUTLIER_X).length / checked.length : 0;

    const auto = nicheAuto(
      scores.map((s) => s.overall),
      topChannels.map((c) => c.subscribers),
      outlierShare,
      top3Share,
      allVideos.map((v) => v.views),
    );
    return { topics: scores, channels: checked, top3Share: +top3Share.toFixed(2), auto };
  });
}
