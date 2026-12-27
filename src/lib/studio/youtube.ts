// Sends videos and their details to YouTube. The video file itself never passes through this server:
// YouTube gives a one-time upload address, and the browser or Claude sends the file straight to it.
import "server-only";
import { accessToken, gget } from "../google";
import { YtError } from "../youtube";
import type { StoredCard } from "./store";

const DATA = "https://www.googleapis.com/youtube/v3";
const UPLOAD = "https://www.googleapis.com/upload/youtube/v3";

export async function channelToken(refreshToken: string) {
  try {
    return await accessToken(refreshToken);
  } catch (e) {
    if (e instanceof YtError && e.status === 401)
      throw new YtError("არხის კავშირს ვადა გაუვიდა. გახსენით სტუდიის გვერდი და თავიდან დააკავშირეთ არხი.", 401);
    throw e;
  }
}

async function failure(res: Response, what: string): Promise<YtError> {
  const error = (await res.json().catch(() => null))?.error;
  const reason: string | undefined = error?.errors?.[0]?.reason;
  console.error("youtube", what, res.status, reason, error?.message);
  if (reason === "quotaExceeded") return new YtError("YouTube API-ის დღიური ლიმიტი ამოიწურა. განახლდება 11:00-12:00-ზე (თბილისის დროით).", 429);
  if (reason === "uploadLimitExceeded") return new YtError("YouTube-მა ამ არხის ატვირთვის ლიმიტი ამოწურულად ჩათვალა. სცადეთ ხვალ.", 429);
  if (reason === "youtubeSignupRequired") return new YtError("ამ Google ანგარიშს YouTube არხი არ აქვს.", 400);
  return new YtError(`${what}: ${error?.message ?? `YouTube-ის შეცდომა (${res.status})`}`, res.status === 401 ? 502 : res.status);
}

const snippet = (c: StoredCard) => ({ title: c.titles[c.chosen], description: c.description, tags: c.keywords, categoryId: c.category });

/**
 * Opens an upload and returns its address. The video starts out private with no date: the schedule is
 * set only after the whole file has arrived, so an upload repeated by mistake can never go public.
 */
export async function openUpload(token: string, c: StoredCard, file: { size: number; type: string }, origin: string) {
  const res = await fetch(`${UPLOAD}/videos?uploadType=resumable&part=snippet,status`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json; charset=UTF-8",
      "x-upload-content-length": String(file.size),
      "x-upload-content-type": file.type,
      origin, // lets the site's own page send the file from the browser
    },
    body: JSON.stringify({
      snippet: snippet(c),
      status: { privacyStatus: "private", selfDeclaredMadeForKids: c.madeForKids, containsSyntheticMedia: c.syntheticMedia },
    }),
  });
  const uri = res.headers.get("location");
  if (!res.ok || !uri) throw await failure(res, "ატვირთვა ვერ დაიწყო");
  return uri;
}

export type Progress = { videoId: string } | { received: number } | { expired: true };

export async function uploadProgress(uri: string, size: number): Promise<Progress> {
  const res = await fetch(uri, { method: "PUT", headers: { "content-range": `bytes */${size}` }, body: "", redirect: "manual" });
  if (res.status === 308) return { received: Number(/-(\d+)$/.exec(res.headers.get("range") ?? "")?.[1] ?? -1) + 1 };
  if (res.status === 404 || res.status === 410) return { expired: true };
  if (!res.ok) throw await failure(res, "ატვირთვის შემოწმება ვერ მოხერხდა");
  const id = (await res.json())?.id;
  if (typeof id !== "string") throw new YtError("YouTube-მა ვიდეოს ID არ დააბრუნა.", 502);
  return { videoId: id };
}

const gone = () => new YtError("ვიდეო YouTube-ზე ვერ მოიძებნა. თუ წაშალეთ, ბარათზე დააჭირეთ „ახალი ვიდეოს ატვირთვას“.", 404);

export async function setThumbnail(token: string, videoId: string, imageUrl: string) {
  const image = await fetch(imageUrl);
  if (!image.ok) throw new YtError("თამბნეილის ფაილი ვერ მოიძებნა.", 502);
  const res = await fetch(`${UPLOAD}/thumbnails/set?videoId=${videoId}&uploadType=media`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "image/jpeg" },
    body: await image.arrayBuffer(),
  });
  if (res.status === 403) {
    await failure(res, "thumbnail");
    throw new YtError("YouTube-მა თამბნეილი არ მიიღო. არხს ტელეფონით ვერიფიკაცია სჭირდება: youtube.com/verify", 403);
  }
  if (res.status === 404) throw gone();
  if (!res.ok) throw await failure(res, "თამბნეილი ვერ დაყენდა");
}

/* eslint-disable @typescript-eslint/no-explicit-any */
const pick = (o: any, keys: string[]) => Object.fromEntries(keys.flatMap((k) => (o?.[k] === undefined ? [] : [[k, o[k]]])));

export type VideoField = "title" | "description" | "keywords" | "category" | "madeForKids" | "syntheticMedia" | "publishAt";
export const VIDEO_FIELDS: VideoField[] = ["title", "description", "keywords", "category", "madeForKids", "syntheticMedia", "publishAt"];

/** Changes only the given fields, so edits made in YouTube Studio to the others survive. */
export async function updateVideo(token: string, c: StoredCard, fields: VideoField[]) {
  const found = await gget(token, `${DATA}/videos?part=snippet,status&id=${c.videoId}`);
  const now = found.items?.[0];
  if (!now) throw gone();
  const has = (f: VideoField) => fields.includes(f);
  const s = pick(now.snippet, ["title", "description", "tags", "categoryId", "defaultLanguage", "defaultAudioLanguage"]);
  const next = snippet(c);
  if (has("title")) s.title = next.title;
  if (has("description")) s.description = next.description;
  if (has("keywords")) s.tags = next.tags;
  if (has("category")) s.categoryId = next.categoryId;
  const st = pick(now.status, ["privacyStatus", "publishAt", "license", "embeddable", "publicStatsViewable", "selfDeclaredMadeForKids", "containsSyntheticMedia"]);
  if (has("madeForKids")) st.selfDeclaredMadeForKids = c.madeForKids;
  if (has("syntheticMedia")) st.containsSyntheticMedia = c.syntheticMedia;
  // A video that is already public or unlisted keeps its visibility.
  if (has("publishAt") && st.privacyStatus === "private") {
    if (!c.publishAt) delete st.publishAt;
    else if (Date.parse(c.publishAt) > Date.now()) st.publishAt = c.publishAt;
    else throw new YtError("გამოქვეყნების დრო უკვე გავიდა, ამიტომ ვიდეო დახურული დარჩა. აირჩიეთ ახალი დრო.", 400);
  }
  const res = await fetch(`${DATA}/videos?part=snippet,status`, {
    method: "PUT",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ id: c.videoId, snippet: s, status: st }),
  });
  if (!res.ok) throw await failure(res, "ვიდეოს მონაცემები ვერ განახლდა");
}

/** Whether the channel still has this video, private ones included. */
export async function videoExists(token: string, videoId: string): Promise<boolean> {
  const r = await gget(token, `${DATA}/videos?part=id&id=${videoId}`);
  if (!Array.isArray(r.items)) throw new YtError("YouTube-მა გაუგებარი პასუხი დააბრუნა. სცადეთ თავიდან.", 502);
  return r.items.length > 0;
}

/** Which of these videos are public now, with the time they went public. */
export async function publicVideos(token: string, ids: string[]): Promise<Map<string, string>> {
  const r = await gget(token, `${DATA}/videos?part=snippet,status&id=${ids.slice(0, 50).join(",")}`);
  return new Map((r.items ?? []).filter((v: any) => v.status?.privacyStatus === "public").map((v: any) => [v.id, v.snippet?.publishedAt ?? new Date().toISOString()]));
}
