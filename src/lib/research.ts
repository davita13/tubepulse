// The site's research tools. Shared by the /api routes and the MCP server, so both give the same scores.
import "server-only";
import { engagementRate, median, nicheAuto, scoreKeyword, viewsPerDay } from "./analysis";
import { DEFAULT_REGION, periodStart, toPeriod, type PeriodId } from "./options";
import { OUTLIER_X } from "./rate";
import { getChannels, getTrending, getUploads, getVideos, searchVideoIds, suggestions, type Channel } from "./youtube";

/** `region` is a country code, or "ALL" for a worldwide search. `period` limits results by publish date (1 year if left out). */
export type Market = { region?: string; lang?: string; period?: PeriodId };

function market({ region: raw, lang, period: rawPeriod }: Market) {
  const period = toPeriod(rawPeriod);
  const isGlobal = (raw || DEFAULT_REGION) === "ALL";
  return { isGlobal, region: isGlobal ? undefined : raw || undefined, lang: lang || undefined, period, since: periodStart(period) };
}

/** Autocomplete needs one language and country. Worldwide means English/US, except for phrases typed in Georgian. */
function suggestFor(q: string, { isGlobal, region, lang }: ReturnType<typeof market>) {
  if (isGlobal) return /[\u10A0-\u10FF]/.test(q) ? suggestions(q, "ka", "GE") : suggestions(q, "en", "US");
  return suggestions(q, lang || "en", region);
}

/** One keyword: scores, related searches, top tags and ranking videos. Costs 1 YouTube search. */
export async function researchKeyword(q: string, where: Market) {
  const m = market(where);
  const { isGlobal, region, lang, period, since } = m;
  const [{ ids, totalResults }, sugg, sugg2] = await Promise.all([
    searchVideoIds(q, { regionCode: region, relevanceLanguage: isGlobal ? undefined : lang, max: 25, publishedAfter: since }),
    suggestFor(q, m),
    suggestFor(q + " ", m),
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
    period,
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
}

/** 1-5 topics of one niche: topic scores, main channels and the 4 automatic points. Costs 1 YouTube search per topic. */
export async function researchNiche(topics: string[], where: Market) {
  const m = market(where);
  const { isGlobal, region, lang, period, since } = m;
  const perTopic = await Promise.all(
    topics.map(async (t) => {
      const [{ ids, totalResults }, sugg] = await Promise.all([
        searchVideoIds(t, { regionCode: region, relevanceLanguage: isGlobal ? undefined : lang, max: 20, publishedAfter: since }),
        suggestFor(t, m),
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

  // Outlier check on the 8 biggest channels in the niche (50x+ rule), among their uploads in the chosen period.
  const checked = await Promise.all(
    topChannels.slice(0, 8).map(async (c) => {
      const ups = c.uploadsPlaylist ? await getUploads(c.uploadsPlaylist, 50, since) : [];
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
  return { period, topics: scores, channels: checked, top3Share: +top3Share.toFixed(2), auto };
}

/** YouTube's most popular videos in a country right now. Uses no searches. */
export async function researchTrending(region: string, category?: string) {
  const videos = await getTrending(region, category);
  return {
    region,
    videos: videos.map((v) => ({
      id: v.id,
      title: v.title,
      thumbnail: v.thumbnail,
      channelId: v.channelId,
      channelTitle: v.channelTitle,
      publishedAt: v.publishedAt,
      duration: v.duration,
      views: v.views,
      viewsPerDay: Math.round(viewsPerDay(v)),
      engagement: +engagementRate(v).toFixed(2),
      tags: v.tags.slice(0, 10),
    })),
  };
}
