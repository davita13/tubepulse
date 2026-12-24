import { configured, redeemCode, refresh } from "@/lib/mcp/oauth";

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "cache-control": "no-store" } });
}

export async function POST(req: Request) {
  if (!configured()) return json({ error: "temporarily_unavailable" }, 503);
  const form = await req.formData().catch(() => new FormData());
  const get = (k: string) => String(form.get(k) ?? "");
  const grant = get("grant_type");
  if (grant !== "authorization_code" && grant !== "refresh_token") return json({ error: "unsupported_grant_type" }, 400);
  const tokens = grant === "authorization_code"
    ? redeemCode({ code: get("code"), clientId: get("client_id"), redirectUri: get("redirect_uri"), verifier: get("code_verifier") })
    : refresh(get("refresh_token"), get("client_id"));
  return tokens ? json(tokens) : json({ error: "invalid_grant" }, 400);
}
