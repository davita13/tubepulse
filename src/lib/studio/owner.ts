import "server-only";
import { getSession, type Session } from "../session";
import { ownerChannels } from "../thumbnails";
import { YtError } from "../youtube";

/** Anyone can sign in to the site, but the studio is only for the channels in THUMBNAIL_CHANNEL_IDS. */
export const isOwner = (channelId: string) => ownerChannels().includes(channelId);

export function requireOwner(req: Request): Session {
  const s = getSession(req);
  if (!s) throw new YtError("გთხოვთ, შეხვიდეთ Google-ით.", 401);
  if (!isOwner(s.channelId)) throw new YtError("სტუდია მხოლოდ საიტის მფლობელისთვისაა.", 403);
  return s;
}
