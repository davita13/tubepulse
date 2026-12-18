import { handle } from "@/lib/route";
import { auth, range } from "@/lib/my";
import { ensureReachJob, reachRows } from "@/lib/google";
import { getVideos } from "@/lib/youtube";

export async function GET(req: Request) {
  return handle(async () => {
    const { token } = await auth(req);
    const { days } = range(req);
    const job = await ensureReachJob(token);
    const { rows, reports } = await reachRows(token, job.id, days);
    const byVideo = new Map<string, { impressions: number; clicks: number }>();
    const byDay = new Map<string, { impressions: number; clicks: number }>();
    let imp = 0, clicks = 0;
    for (const r of rows) {
      const c = r.impressions * r.ctr;
      imp += r.impressions; clicks += c;
      const v = byVideo.get(r.videoId) ?? { impressions: 0, clicks: 0 };
      v.impressions += r.impressions; v.clicks += c; byVideo.set(r.videoId, v);
      const d = byDay.get(r.date) ?? { impressions: 0, clicks: 0 };
      d.impressions += r.impressions; d.clicks += c; byDay.set(r.date, d);
    }
    const top = [...byVideo.entries()].sort((a, b) => b[1].impressions - a[1].impressions).slice(0, 25);
    const meta = new Map((await getVideos(top.map(([id]) => id))).map((v) => [v.id, v]));
    return {
      status: reports ? "ready" : "pending",
      jobCreated: job.createTime,
      reports,
      impressions: imp,
      ctr: imp ? clicks / imp : null,
      daily: [...byDay.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([d, x]) => ({ date: ((x) => `${x.slice(0, 4)}-${x.slice(4, 6)}-${x.slice(6, 8)}`)(d.replace(/-/g, "")), impressions: x.impressions, ctr: x.impressions ? x.clicks / x.impressions : 0 })),
      videos: top.map(([id, x]) => ({ id, title: meta.get(id)?.title ?? id, thumbnail: meta.get(id)?.thumbnail ?? "", impressions: x.impressions, ctr: x.impressions ? x.clicks / x.impressions : 0 })),
    };
  });
}
