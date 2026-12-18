import "server-only";
import { YtError } from "./youtube";
import { getSession } from "./session";
import { accessToken } from "./google";

export async function auth(req: Request) {
  const s = getSession(req);
  if (!s) throw new YtError("გთხოვთ, შეხვიდეთ Google-ით.", 401);
  return { session: s, token: await accessToken(s.rt) };
}

export function range(req: Request) {
  const days = Math.min(365, Math.max(7, +(new URL(req.url).searchParams.get("days") ?? 28) || 28));
  const end = new Date(Date.now() - 86400000);
  const start = new Date(end.getTime() - (days - 1) * 86400000);
  const prevEnd = new Date(start.getTime() - 86400000);
  const prevStart = new Date(prevEnd.getTime() - (days - 1) * 86400000);
  return { days, start, end, prevStart, prevEnd };
}
