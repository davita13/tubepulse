// OAuth + YouTube Analytics / Reporting API helpers (server only).
import "server-only";
import { YtError } from "./youtube";

export const SCOPES = [
  "https://www.googleapis.com/auth/youtube.readonly",
  "https://www.googleapis.com/auth/yt-analytics.readonly",
];

/** Asked for only when the owner connects a channel in the studio: lets the site upload and edit videos. */
export const MANAGE_SCOPE = "https://www.googleapis.com/auth/youtube.force-ssl";

export function oauthConfig(req: Request) {
  const id = process.env.GOOGLE_CLIENT_ID;
  const secret = process.env.GOOGLE_CLIENT_SECRET;
  if (!id || !secret) throw new YtError("Google-ით შესვლა ჯერ არ არის მორგებული (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET).", 500);
  const url = new URL(req.url);
  const proto = req.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? url.host;
  return { id, secret, redirect: `${proto}://${host}/api/auth/callback`, origin: `${proto}://${host}` };
}

const tokenCache = new Map<string, { token: string; exp: number }>();

export async function exchangeCode(req: Request, code: string) {
  const { id, secret, redirect } = oauthConfig(req);
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code, client_id: id, client_secret: secret, redirect_uri: redirect, grant_type: "authorization_code" }),
  });
  const j = await res.json();
  if (!res.ok) throw new YtError(j.error_description ?? j.error ?? "შესვლა ვერ მოხერხდა", 400);
  return j as { access_token: string; refresh_token?: string; expires_in: number; scope?: string };
}

export async function accessToken(rt: string): Promise<string> {
  const hit = tokenCache.get(rt);
  if (hit && hit.exp > Date.now() + 60_000) return hit.token;
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID ?? "", client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "", refresh_token: rt, grant_type: "refresh_token" }),
  });
  const j = await res.json();
  if (!res.ok) throw new YtError("სესიას ვადა გაუვიდა. გთხოვთ, ხელახლა შეხვიდეთ.", 401);
  tokenCache.set(rt, { token: j.access_token, exp: Date.now() + j.expires_in * 1000 });
  return j.access_token as string;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export async function gget<T = any>(token: string, url: string): Promise<T> {
  const res = await fetch(url, { headers: { authorization: `Bearer ${token}` }, cache: "no-store" });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg: string = body?.error?.message ?? `Google API შეცდომა (${res.status})`;
    if (res.status === 403 && /has not been used|disabled/i.test(msg))
      throw new YtError("Google Cloud-ში ჩასართავია YouTube Analytics API და YouTube Reporting API.", 403);
    throw new YtError(msg, res.status);
  }
  return body as T;
}

export type Row = (string | number)[];
export async function analytics(token: string, params: Record<string, string | number | undefined>) {
  const qs = new URLSearchParams({ ids: "channel==MINE" });
  for (const [k, v] of Object.entries(params)) if (v !== undefined) qs.set(k, String(v));
  const r = await gget<{ columnHeaders?: { name: string }[]; rows?: Row[] }>(token, `https://youtubeanalytics.googleapis.com/v2/reports?${qs}`);
  const cols = (r.columnHeaders ?? []).map((c) => c.name);
  return (r.rows ?? []).map((row) => Object.fromEntries(cols.map((c, i) => [c, row[i]])) as Record<string, any>);
}

export function ymd(d: Date) {
  return d.toISOString().slice(0, 10);
}

// ---------- Reporting API (impressions & CTR) ----------
const REACH = "channel_reach_basic_a1";
const RP = "https://youtubereporting.googleapis.com/v1";

export async function ensureReachJob(token: string): Promise<{ id: string; createTime: string; created: boolean }> {
  const jobs = await gget<{ jobs?: { id: string; reportTypeId: string; createTime: string }[] }>(token, `${RP}/jobs`);
  const found = jobs.jobs?.find((j) => j.reportTypeId === REACH);
  if (found) return { id: found.id, createTime: found.createTime, created: false };
  const res = await fetch(`${RP}/jobs`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ reportTypeId: REACH, name: "DG Creator Analytics reach" }),
  });
  const j = await res.json();
  if (!res.ok) throw new YtError(j?.error?.message ?? "Reporting job ვერ შეიქმნა", res.status);
  return { id: j.id, createTime: j.createTime, created: true };
}

export type ReachRow = { date: string; videoId: string; impressions: number; ctr: number };

export async function reachRows(token: string, jobId: string, days: number): Promise<{ rows: ReachRow[]; reports: number }> {
  const since = new Date(Date.now() - (days + 3) * 86400000).toISOString();
  const list = await gget<{ reports?: { id: string; startTime: string; downloadUrl: string; createTime: string }[] }>(
    token, `${RP}/jobs/${jobId}/reports?createdAfter=${encodeURIComponent(since)}&pageSize=100`);
  // Keep the newest report per day (Google sometimes re-issues a day's report).
  const byDay = new Map<string, { downloadUrl: string; createTime: string }>();
  for (const r of list.reports ?? []) {
    const day = r.startTime.slice(0, 10);
    const prev = byDay.get(day);
    if (!prev || prev.createTime < r.createTime) byDay.set(day, r);
  }
  const picked = [...byDay.entries()].sort((a, b) => b[0].localeCompare(a[0])).slice(0, days);
  const rows: ReachRow[] = [];
  await Promise.all(picked.map(async ([, r]) => {
    const res = await fetch(r.downloadUrl, { headers: { authorization: `Bearer ${token}` } });
    if (!res.ok) return;
    const text = await res.text();
    const lines = text.trim().split(/\r?\n/);
    const head = lines.shift()?.split(",") ?? [];
    const iD = head.indexOf("date"), iV = head.indexOf("video_id"), iI = head.indexOf("video_thumbnail_impressions"), iC = head.indexOf("video_thumbnail_impressions_ctr");
    for (const l of lines) {
      const c = l.split(",");
      const ctrRaw = +c[iC] || 0;
      rows.push({ date: c[iD], videoId: c[iV], impressions: +c[iI] || 0, ctr: ctrRaw > 1 ? ctrRaw / 100 : ctrRaw });
    }
  }));
  return { rows, reports: picked.length };
}
