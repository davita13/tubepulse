import { OUTLIER_X } from "@/lib/rate";
import { bad, handle, param } from "@/lib/route";
import { getUploads, resolveChannel } from "@/lib/youtube";
import { DAY, engagementRate, median, viewsPerDay, withOutlierScore } from "@/lib/analysis";

export async function GET(req: Request) {
  return handle(async () => {
    const q = param(req, "q", 300);
    if (!q) bad("ჩაწერეთ არხის ბმული, @handle ან სახელი.");
    const channel = await resolveChannel(q);
    if (!channel) bad("არხი ვერ მოიძებნა.");
    const uploads = channel.uploadsPlaylist ? await getUploads(channel.uploadsPlaylist, 50) : [];
    const longs = uploads.filter((v) => v.duration > 180);
    const shorts = uploads.filter((v) => v.duration <= 180);
    const videos = withOutlierScore(uploads).map((v) => ({
      id: v.id,
      title: v.title,
      thumbnail: v.thumbnail,
      publishedAt: v.publishedAt,
      duration: v.duration,
      views: v.views,
      likes: v.likes,
      comments: v.comments,
      viewsPerDay: Math.round(viewsPerDay(v)),
      engagement: +engagementRate(v).toFixed(2),
      outlier: +v.outlier.toFixed(2),
      tags: v.tags.slice(0, 15),
    }));

    const dates = uploads.map((v) => new Date(v.publishedAt).getTime()).sort((a, b) => b - a);
    const spanDays = dates.length > 1 ? (dates[0] - dates[dates.length - 1]) / DAY : 0;
    const perWeek = spanDays > 0 ? ((dates.length - 1) / spanDays) * 7 : 0;
    const weekday = new Array(7).fill(0) as number[];
    const weekdayViews = new Array(7).fill(0) as number[];
    for (const v of uploads) {
      const d = new Date(v.publishedAt).getUTCDay();
      weekday[d]++;
      weekdayViews[d] += v.views;
    }
    const tagCount = new Map<string, number>();
    for (const v of uploads) for (const t of v.tags) tagCount.set(t.toLowerCase(), (tagCount.get(t.toLowerCase()) ?? 0) + 1);

    return {
      channel,
      stats: {
        analysed: uploads.length,
        medianViews: Math.round(median(uploads.map((v) => v.views))),
        avgViews: uploads.length ? Math.round(uploads.reduce((s, v) => s + v.views, 0) / uploads.length) : 0,
        medianLong: Math.round(median(longs.map((v) => v.views))),
        medianShorts: Math.round(median(shorts.map((v) => v.views))),
        longCount: longs.length,
        shortsCount: shorts.length,
        engagement: +median(uploads.map(engagementRate)).toFixed(2),
        uploadsPerWeek: +perWeek.toFixed(1),
        daysSinceLast: dates[0] ? Math.floor((Date.now() - dates[0]) / DAY) : null,
        outliers: videos.filter((v) => v.outlier >= OUTLIER_X).length,
        viewsPerSub: channel.subscribers ? +(median(uploads.map((v) => v.views)) / channel.subscribers * 100).toFixed(1) : null,
        weekday: weekday.map((count, i) => ({ day: i, count, avgViews: count ? Math.round(weekdayViews[i] / count) : 0 })),
        topTags: [...tagCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([tag, count]) => ({ tag, count })),
      },
      videos,
    };
  });
}
