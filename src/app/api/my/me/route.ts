import { connection } from "next/server";
import { getSession } from "@/lib/session";

export async function GET(req: Request) {
  await connection();
  const configured = !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
  const s = configured ? getSession(req) : null;
  return Response.json({ configured, user: s ? { channelId: s.channelId, title: s.title, thumbnail: s.thumbnail } : null }, { headers: { "Cache-Control": "no-store" } });
}
