import { SESSION_COOKIE, cookieHeader } from "@/lib/session";

export async function POST() {
  return new Response(JSON.stringify({ ok: true }), { headers: { "content-type": "application/json", "set-cookie": cookieHeader(SESSION_COOKIE, "", 0) } });
}
