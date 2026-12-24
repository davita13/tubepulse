import { consentPage, errorPage } from "@/lib/mcp/consent";
import { MIN_PASSWORD, configured, endpoints, issueCode, passwordMatches, redirectAllowed } from "@/lib/mcp/oauth";

const FIELDS = ["response_type", "client_id", "redirect_uri", "code_challenge", "code_challenge_method", "state", "resource"] as const;
type Params = Partial<Record<(typeof FIELDS)[number], string>>;

function read(src: URLSearchParams | FormData): Params {
  const out: Params = {};
  for (const f of FIELDS) {
    const v = src.get(f);
    if (typeof v === "string" && v) out[f] = v;
  }
  return out;
}

function back(req: Request, p: Params, result: Record<string, string>) {
  const url = new URL(p.redirect_uri!);
  for (const [k, v] of Object.entries(result)) url.searchParams.set(k, v);
  if (p.state) url.searchParams.set("state", p.state);
  url.searchParams.set("iss", endpoints(req).issuer);
  return new Response(null, { status: 303, headers: { location: url.toString(), "cache-control": "no-store" } });
}

/** Returns a response when the request can't go on, otherwise null. */
function reject(req: Request, p: Params) {
  if (!configured()) return errorPage(`სერვერზე MCP_PASSWORD არ არის მითითებული ან ${MIN_PASSWORD} სიმბოლოზე მოკლეა.`, 503);
  // An unknown client or address must never be redirected to.
  if (!p.client_id || !p.redirect_uri || !redirectAllowed(p.client_id, p.redirect_uri))
    return errorPage("ეს აპლიკაცია ნებადართულ სიაში არ არის. დაკავშირება მხოლოდ Claude-ს შეუძლია.", 400);
  if (p.response_type !== "code") return back(req, p, { error: "unsupported_response_type" });
  if (p.code_challenge_method !== "S256" || !p.code_challenge) return back(req, p, { error: "invalid_request", error_description: "PKCE S256 is required" });
  if (p.resource && p.resource !== endpoints(req).resource) return back(req, p, { error: "invalid_target" });
  return null;
}

export async function GET(req: Request) {
  const p = read(new URL(req.url).searchParams);
  return reject(req, p) ?? consentPage(p.redirect_uri!, p as Record<string, string>);
}

export async function POST(req: Request) {
  const form = await req.formData().catch(() => new FormData());
  const p = read(form);
  const rejected = reject(req, p);
  if (rejected) return rejected;
  if (!passwordMatches(String(form.get("password") ?? ""))) {
    await new Promise((r) => setTimeout(r, 1000)); // slows down guessing
    return consentPage(p.redirect_uri!, p as Record<string, string>, "პაროლი არასწორია.");
  }
  const code = issueCode({ clientId: p.client_id!, redirectUri: p.redirect_uri!, challenge: p.code_challenge!, resource: endpoints(req).resource });
  return back(req, p, { code });
}
