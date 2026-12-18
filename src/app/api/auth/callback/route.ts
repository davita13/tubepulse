import { exchangeCode, gget, oauthConfig, ensureReachJob } from "@/lib/google";
import { SESSION_COOKIE, STATE_COOKIE, cookieHeader, readCookie, seal } from "@/lib/session";

function back(origin: string, error?: string) {
  return new Response(null, { status: 302, headers: { location: `${origin}/my${error ? `?error=${encodeURIComponent(error)}` : ""}` } });
}

export async function GET(req: Request) {
  let origin = new URL(req.url).origin;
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
    // Start collecting impressions/CTR reports right away (they arrive in 1–2 days).
    await ensureReachJob(tok.access_token).catch(() => null);
    const session = seal({ rt: tok.refresh_token, channelId: c.id, title: c.snippet?.title ?? "", thumbnail: c.snippet?.thumbnails?.default?.url ?? "", at: Date.now() });
    const headers = new Headers({ location: `${origin}/my` });
    headers.append("set-cookie", cookieHeader(SESSION_COOKIE, session, 60 * 60 * 24 * 180));
    headers.append("set-cookie", cookieHeader(STATE_COOKIE, "", 0));
    return new Response(null, { status: 302, headers });
  } catch (e) {
    return back(origin, e instanceof Error ? e.message : "შესვლა ვერ მოხერხდა");
  }
}
