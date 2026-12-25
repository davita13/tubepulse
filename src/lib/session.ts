// Encrypted, httpOnly cookie session (no database). The key is derived from GOOGLE_CLIENT_SECRET.
import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

export const SESSION_COOKIE = "tp_s";
export const STATE_COOKIE = "tp_state";

/** Marks a sign-in that was started from the studio. */
export const STUDIO_STATE = "studio-";

export type Session = { rt: string; channelId: string; title: string; thumbnail: string; at?: number };

function key() {
  const secret = process.env.GOOGLE_CLIENT_SECRET;
  if (!secret) throw new Error("GOOGLE_CLIENT_SECRET არ არის მითითებული.");
  return createHash("sha256").update("tubepulse-session:" + secret).digest();
}

/** AES-256-GCM. Uses the session key unless another 32-byte key is given. */
export function seal(data: unknown, k = key()): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", k, iv);
  const enc = Buffer.concat([c.update(JSON.stringify(data), "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), enc]).toString("base64url");
}

export function unseal<T>(token: string | undefined, k?: Buffer): T | null {
  if (!token) return null;
  try {
    const raw = Buffer.from(token, "base64url");
    const d = createDecipheriv("aes-256-gcm", k ?? key(), raw.subarray(0, 12));
    d.setAuthTag(raw.subarray(12, 28));
    return JSON.parse(Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString("utf8")) as T;
  } catch {
    return null;
  }
}

export function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.get("cookie") ?? "";
  for (const part of header.split(/;\s*/)) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i) === name) return decodeURIComponent(part.slice(i + 1));
  }
  return undefined;
}

export function getSession(req: Request): Session | null {
  return unseal<Session>(readCookie(req, SESSION_COOKIE));
}

export function cookieHeader(name: string, value: string, maxAge: number) {
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}
