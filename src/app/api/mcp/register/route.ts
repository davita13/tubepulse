import { REGISTERED_CLIENT, redirectAllowed } from "@/lib/mcp/oauth";

// Dynamic Client Registration, for when Claude uses "automatic registration". Nothing is stored:
// every caller gets the same public client id, and only Claude's own redirect addresses are accepted.
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { redirect_uris?: unknown; client_name?: unknown } | null;
  const uris = body?.redirect_uris;
  if (!Array.isArray(uris) || !uris.length || !uris.every((u) => typeof u === "string" && redirectAllowed(REGISTERED_CLIENT, u)))
    return Response.json({ error: "invalid_redirect_uri" }, { status: 400 });
  return Response.json(
    {
      client_id: REGISTERED_CLIENT,
      client_name: typeof body?.client_name === "string" ? body.client_name : "Claude",
      redirect_uris: uris,
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    },
    { status: 201, headers: { "cache-control": "no-store" } },
  );
}
