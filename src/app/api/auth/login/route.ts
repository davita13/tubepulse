import { randomBytes } from "node:crypto";
import { SCOPES, oauthConfig } from "@/lib/google";
import { STATE_COOKIE, cookieHeader } from "@/lib/session";

export async function GET(req: Request) {
  try {
    const { id, redirect } = oauthConfig(req);
    const state = randomBytes(16).toString("hex");
    const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    url.search = new URLSearchParams({
      client_id: id,
      redirect_uri: redirect,
      response_type: "code",
      scope: SCOPES.join(" "),
      access_type: "offline",
      prompt: "consent",
      include_granted_scopes: "true",
      state,
    }).toString();
    return new Response(null, { status: 302, headers: { location: url.toString(), "set-cookie": cookieHeader(STATE_COOKIE, state, 600) } });
  } catch (e) {
    return Response.redirect(new URL(`/my?error=${encodeURIComponent(e instanceof Error ? e.message : "error")}`, req.url), 302);
  }
}
