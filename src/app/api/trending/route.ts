import { handle, param } from "@/lib/route";
import { getTrending } from "@/lib/youtube";
import { engagementRate, viewsPerDay } from "@/lib/analysis";

export async function GET(req: Request) {
  return handle(async () => {
    const region = (param(req, "region", 2) || "GE").toUpperCase();
    const category = param(req, "category", 3) || undefined;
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
  });
}
