import { MANAGE_SCOPE, exchangeCode, gget, oauthConfig, ensureReachJob } from "@/lib/google";
import { SESSION_COOKIE, STATE_COOKIE, STUDIO_STATE, cookieHeader, readCookie, seal } from "@/lib/session";
import { isOwner } from "@/lib/studio/owner";
import { connectChannel } from "@/lib/studio/store";

export async function GET(req: Request) {
  let origin = new URL(req.url).origin;
  const studio = new URL(req.url).searchParams.get("state")?.startsWith(STUDIO_STATE) ?? false;
  const page = studio ? "/studio" : "/my";
  const back = (origin: string, error: string) =>
    new Response(null, { status: 302, headers: { location: `${origin}${page}?error=${encodeURIComponent(error)}` } });
  try {
    origin = oauthConfig(req).origin;
    const u = new URL(req.url);
    if (u.searchParams.get("error")) return back(origin, "შესვლა გაუქმდა.");
    const code = u.searchParams.get("code");
    const state = u.searchParams.get("state");
    if (!code || !state || state !== readCookie(req, STATE_COOKIE)) return back(origin, "შესვლის სესია ვადაგასულია, სცადეთ თავიდან.");
    const tok = await exchangeCode(req, code);
    if (!tok.refresh_token) return back(origin, "Google-მა წვდომა არ დაგვიბრუნა. სცადეთ თავიდან.");
    const ch = await gget(tok.access_token, "https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true");
    const c = ch.items?.[0];
    if (!c) return back(origin, "ამ Google ანგარიშზე YouTube არხი ვერ მოიძებნა. აირჩიეთ არხის ანგარიში.");
    if (studio) {
      if (!isOwner(c.id)) return back(origin, `ამ არხს სტუდიაზე წვდომა არ აქვს. Vercel-ში THUMBNAIL_CHANNEL_IDS-ს დაამატეთ: ${c.id}`);
      if (!tok.scope?.split(" ").includes(MANAGE_SCOPE)) return back(origin, "Google-ის ფანჯარაში YouTube-ის ვიდეოების მართვის უფლებაც უნდა მონიშნოთ.");
      await connectChannel({ id: c.id, title: c.snippet?.title ?? "", thumbnail: c.snippet?.thumbnails?.default?.url ?? "" }, tok.refresh_token);
    }
    // Start collecting impressions/CTR reports right away (they arrive in 1–2 days).
    await ensureReachJob(tok.access_token).catch(() => null);
    const session = seal({ rt: tok.refresh_token, channelId: c.id, title: c.snippet?.title ?? "", thumbnail: c.snippet?.thumbnails?.default?.url ?? "", at: Date.now() });
    const headers = new Headers({ location: `${origin}${page}` });
    headers.append("set-cookie", cookieHeader(SESSION_COOKIE, session, 60 * 60 * 24 * 180));
    headers.append("set-cookie", cookieHeader(STATE_COOKIE, "", 0));
    return new Response(null, { status: 302, headers });
  } catch (e) {
    return back(origin, e instanceof Error ? e.message : "შესვლა ვერ მოხერხდა");
  }
}
