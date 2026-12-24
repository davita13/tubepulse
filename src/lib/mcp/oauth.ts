// Minimal OAuth 2.1 server for the MCP endpoint: one owner, one password, no database.
// Codes and tokens are encrypted with a key derived from MCP_PASSWORD, so changing the
// password on the server signs every connected Claude out.
import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { getPublicOrigin } from "mcp-handler";
import { seal, unseal } from "../session";

export const MIN_PASSWORD = 16;
const CODE_TTL = 60;
const ACCESS_TTL = 60 * 60;
const REFRESH_TTL = 60 * 60 * 24 * 90;

const CLAUDE_CALLBACK = "https://claude.ai/api/mcp/auth_callback";
const LOOPBACK = ["http://localhost/callback", "http://127.0.0.1/callback"];

/** Client id handed out by /api/mcp/register. */
export const REGISTERED_CLIENT = "tubepulse-mcp";

// Only Claude may connect. The first two ids are the client metadata documents Anthropic publishes
// for the Claude apps and for Claude Code; their redirect URIs are pinned here instead of fetched.
const CLIENTS = new Map<string, string[]>([
  ["https://claude.ai/oauth/mcp-oauth-client-metadata", [CLAUDE_CALLBACK]],
  ["https://claude.ai/oauth/claude-code-client-metadata", LOOPBACK],
  [REGISTERED_CLIENT, [CLAUDE_CALLBACK, ...LOOPBACK]],
]);

/** Claude Code listens on a random local port, so the port is ignored for loopback addresses only. */
function withoutLoopbackPort(uri: string) {
  return uri.replace(/^(http:\/\/(?:localhost|127\.0\.0\.1)):\d{1,5}(?=\/)/, "$1");
}

export function redirectAllowed(clientId: string, redirectUri: string) {
  return CLIENTS.get(clientId)?.includes(withoutLoopbackPort(redirectUri)) ?? false;
}

export function endpoints(req: Request) {
  const issuer = getPublicOrigin(req);
  return {
    issuer,
    resource: `${issuer}/api/mcp`,
    authorize: `${issuer}/api/mcp/authorize`,
    token: `${issuer}/api/mcp/token`,
    register: `${issuer}/api/mcp/register`,
  };
}

/** The password, or null when it is missing or too short to protect a public URL. */
function password() {
  const p = process.env.MCP_PASSWORD ?? "";
  return p.length >= MIN_PASSWORD ? p : null;
}

export const configured = () => password() !== null;

const sha256 = (s: string) => createHash("sha256").update(s).digest();

export function passwordMatches(input: string) {
  const p = password();
  return p !== null && timingSafeEqual(sha256(input), sha256(p));
}

// ---------- Codes and tokens ----------
type Kind = "code" | "access" | "refresh";
type Grant = { clientId: string; resource: string };
type Code = Grant & { redirectUri: string; challenge: string };
type Sealed<T> = T & { kind: Kind; exp: number };

const now = () => Math.floor(Date.now() / 1000);

function tokenKey() {
  const p = password();
  if (!p) throw new Error("MCP_PASSWORD არ არის მითითებული.");
  return sha256("tubepulse-mcp:" + p);
}

function issue(kind: Kind, data: Grant, ttl: number) {
  return seal({ ...data, kind, exp: now() + ttl }, tokenKey());
}

function open<T extends Grant>(kind: Kind, token: string | undefined): Sealed<T> | null {
  if (!token || !configured()) return null;
  const t = unseal<Sealed<T>>(token, tokenKey());
  return t && t.kind === kind && t.exp > now() ? t : null;
}

export const issueCode = (c: Code) => issue("code", c, CODE_TTL);
export const openAccess = (token: string | undefined) => open<Grant>("access", token);

function tokens({ clientId, resource }: Grant) {
  const grant = { clientId, resource };
  return {
    access_token: issue("access", grant, ACCESS_TTL),
    token_type: "Bearer",
    expires_in: ACCESS_TTL,
    refresh_token: issue("refresh", grant, REFRESH_TTL),
  };
}

// Blocks code reuse within one server instance; across instances the 60-second lifetime and PKCE do.
const usedCodes = new Map<string, number>();

export function redeemCode(p: { code: string; clientId: string; redirectUri: string; verifier: string }) {
  const c = open<Code>("code", p.code);
  if (!c || c.clientId !== p.clientId || c.redirectUri !== p.redirectUri) return null;
  if (createHash("sha256").update(p.verifier).digest("base64url") !== c.challenge) return null;
  for (const [k, exp] of usedCodes) if (exp <= now()) usedCodes.delete(k);
  if (usedCodes.has(p.code)) return null;
  usedCodes.set(p.code, c.exp);
  return tokens(c);
}

export function refresh(token: string, clientId: string) {
  const r = open<Grant>("refresh", token);
  return r && r.clientId === clientId ? tokens(r) : null;
}
