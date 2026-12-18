import { bad, handle, param } from "@/lib/route";
import { extractVideoId, getChannels, getUploads, getVideos } from "@/lib/youtube";
import { auditVideo, engagementRate, guessKeyword, median, viewsPerDay } from "@/lib/analysis";

export async function GET(req: Request) {
  return handle(async () => {
    const id = extractVideoId(param(req, "q", 300));
    if (!id) bad("ჩაწერეთ ვიდეოს ბმული ან ID.");
    const [video] = await getVideos([id]);
    if (!video) bad("ვიდეო ვერ მოიძებნა.");
    const [channel] = await getChannels([video.channelId]);
    const recent = channel?.uploadsPlaylist ? await getUploads(channel.uploadsPlaylist, 30) : [];
    const channelMedian = median(recent.filter((v) => v.id !== video.id).map((v) => v.views));
    const kw = param(req, "kw", 100) || guessKeyword(video);
    return {
      video,
      channel: channel ? { id: channel.id, title: channel.title, thumbnail: channel.thumbnail, subscribers: channel.subscribers, handle: channel.handle } : null,
      keyword: kw,
      metrics: {
        viewsPerDay: Math.round(viewsPerDay(video)),
        engagement: +engagementRate(video).toFixed(2),
        likeRate: video.views ? +((video.likes / video.views) * 100).toFixed(2) : 0,
        commentRate: video.views ? +((video.comments / video.views) * 1000).toFixed(2) : 0,
        vsChannel: channelMedian ? +(video.views / channelMedian).toFixed(2) : null,
        channelMedian: Math.round(channelMedian),
      },
      audit: auditVideo(video, kw),
    };
  });
}
