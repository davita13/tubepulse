import { randomBytes } from "node:crypto";
import { MANAGE_SCOPE, SCOPES, oauthConfig } from "@/lib/google";
import { STATE_COOKIE, STUDIO_STATE, cookieHeader } from "@/lib/session";

export async function GET(req: Request) {
  // ?studio=1 connects a channel for uploading; a normal sign-in only reads.
  const studio = new URL(req.url).searchParams.get("studio") === "1";
  try {
    const { id, redirect } = oauthConfig(req);
    const state = (studio ? STUDIO_STATE : "") + randomBytes(16).toString("hex");
    const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    url.search = new URLSearchParams({
      client_id: id,
      redirect_uri: redirect,
      response_type: "code",
      scope: [...SCOPES, ...(studio ? [MANAGE_SCOPE] : [])].join(" "),
      access_type: "offline",
      prompt: studio ? "consent select_account" : "consent",
      include_granted_scopes: "true",
      state,
    }).toString();
    return new Response(null, { status: 302, headers: { location: url.toString(), "set-cookie": cookieHeader(STATE_COOKIE, state, 600) } });
  } catch (e) {
    return Response.redirect(new URL(`/${studio ? "studio" : "my"}?error=${encodeURIComponent(e instanceof Error ? e.message : "error")}`, req.url), 302);
  }
}
