// Server-only helpers for the YouTube Data API v3.
// The API key lives in the YOUTUBE_API_KEY environment variable and never reaches the browser.
import "server-only";

const API = "https://www.googleapis.com/youtube/v3";

export class YtError extends Error {
  status: number;
  constructor(message: string, status = 500) {
    super(message);
    this.status = status;
  }
}

// Small in-memory cache: saves daily API quota when the same thing is looked up again.
const cache = new Map<string, { at: number; data: unknown }>();
const TTL = 1000 * 60 * 60 * 3; // 3 hours

async function yt<T>(path: string, params: Record<string, string | number | undefined>): Promise<T> {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) throw new YtError("YOUTUBE_API_KEY არ არის მითითებული სერვერზე.", 500);
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") qs.set(k, String(v));
  const cacheKey = `${path}?${qs.toString()}`;
  const hit = cache.get(cacheKey);
  if (hit && Date.now() - hit.at < TTL) return hit.data as T;
  qs.set("key", key);
  const res = await fetch(`${API}/${path}?${qs.toString()}`, { cache: "no-store" });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const reason = body?.error?.errors?.[0]?.reason as string | undefined;
    if (reason === "quotaExceeded" || reason === "dailyLimitExceeded")
      throw new YtError("YouTube API-ის დღიური ლიმიტი ამოიწურა. სცადეთ ხვალ.", 429);
    if (reason === "keyInvalid" || res.status === 400 && /API key/i.test(body?.error?.message ?? ""))
      throw new YtError("YouTube API გასაღები არასწორია.", 500);
    throw new YtError(body?.error?.message ?? `YouTube API შეცდომა (${res.status})`, res.status);
  }
  cache.set(cacheKey, { at: Date.now(), data: body });
  if (cache.size > 2000) cache.delete(cache.keys().next().value as string);
  return body as T;
}

// ---------- Types ----------
export type Video = {
  id: string;
  title: string;
  description: string;
  channelId: string;
  channelTitle: string;
  publishedAt: string;
  thumbnail: string;
  tags: string[];
  categoryId?: string;
  duration: number; // seconds
  definition?: string;
  caption?: boolean;
  madeForKids?: boolean;
  views: number;
  likes: number;
  comments: number;
};

export type Channel = {
  id: string;
  title: string;
  handle?: string;
  description: string;
  thumbnail: string;
  banner?: string;
  country?: string;
  publishedAt: string;
  subscribers: number;
  hiddenSubscribers: boolean;
  views: number;
  videoCount: number;
  uploadsPlaylist?: string;
  keywords: string[];
};

/* eslint-disable @typescript-eslint/no-explicit-any */
function parseDuration(iso?: string): number {
  if (!iso) return 0;
  const m = iso.match(/P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!m) return 0;
  return (+(m[1] ?? 0)) * 86400 + (+(m[2] ?? 0)) * 3600 + (+(m[3] ?? 0)) * 60 + (+(m[4] ?? 0));
}

function toVideo(v: any): Video {
  const t = v.snippet?.thumbnails ?? {};
  return {
    id: v.id,
    title: v.snippet?.title ?? "",
    description: v.snippet?.description ?? "",
    channelId: v.snippet?.channelId ?? "",
    channelTitle: v.snippet?.channelTitle ?? "",
    publishedAt: v.snippet?.publishedAt ?? "",
    thumbnail: (t.maxres ?? t.high ?? t.medium ?? t.default)?.url ?? "",
    tags: v.snippet?.tags ?? [],
    categoryId: v.snippet?.categoryId,
    duration: parseDuration(v.contentDetails?.duration),
    definition: v.contentDetails?.definition,
    caption: v.contentDetails?.caption === "true",
    madeForKids: v.status?.madeForKids,
    views: +(v.statistics?.viewCount ?? 0),
    likes: +(v.statistics?.likeCount ?? 0),
    comments: +(v.statistics?.commentCount ?? 0),
  };
}

function toChannel(c: any): Channel {
  const t = c.snippet?.thumbnails ?? {};
  const kw: string = c.brandingSettings?.channel?.keywords ?? "";
  return {
    id: c.id,
    title: c.snippet?.title ?? "",
    handle: c.snippet?.customUrl,
    description: c.snippet?.description ?? "",
    thumbnail: (t.high ?? t.medium ?? t.default)?.url ?? "",
    banner: c.brandingSettings?.image?.bannerExternalUrl,
    country: c.snippet?.country,
    publishedAt: c.snippet?.publishedAt ?? "",
    subscribers: +(c.statistics?.subscriberCount ?? 0),
    hiddenSubscribers: !!c.statistics?.hiddenSubscriberCount,
    views: +(c.statistics?.viewCount ?? 0),
    videoCount: +(c.statistics?.videoCount ?? 0),
    uploadsPlaylist: c.contentDetails?.relatedPlaylists?.uploads,
    keywords: (kw.match(/"[^"]+"|\S+/g) ?? []).map((s) => s.replace(/"/g, "")),
  };
}

// ---------- Calls ----------
export async function getVideos(ids: string[]): Promise<Video[]> {
  const out: Video[] = [];
  for (let i = 0; i < ids.length; i += 50) {
    const chunk = ids.slice(i, i + 50);
    if (!chunk.length) continue;
    const r = await yt<any>("videos", {
      part: "snippet,statistics,contentDetails,status",
      id: chunk.join(","),
      maxResults: 50,
    });
    out.push(...(r.items ?? []).map(toVideo));
  }
  return out;
}

export async function getChannels(ids: string[]): Promise<Channel[]> {
  const out: Channel[] = [];
  const uniq = [...new Set(ids)].filter(Boolean);
  for (let i = 0; i < uniq.length; i += 50) {
    const r = await yt<any>("channels", {
      part: "snippet,statistics,contentDetails,brandingSettings",
      id: uniq.slice(i, i + 50).join(","),
      maxResults: 50,
    });
    out.push(...(r.items ?? []).map(toChannel));
  }
  return out;
}

/** Search (costs 100 quota units per call — cached). */
export async function searchVideoIds(q: string, opts: { regionCode?: string; relevanceLanguage?: string; max?: number; order?: string; publishedAfter?: string } = {}) {
  const r = await yt<any>("search", {
    part: "snippet",
    type: "video",
    q,
    maxResults: opts.max ?? 25,
    regionCode: opts.regionCode,
    relevanceLanguage: opts.relevanceLanguage,
    order: opts.order ?? "relevance",
    publishedAfter: opts.publishedAfter,
  });
  return {
    ids: (r.items ?? []).map((i: any) => i.id?.videoId).filter(Boolean) as string[],
    totalResults: +(r.pageInfo?.totalResults ?? 0),
  };
}

/** Accepts a channel URL, @handle, channel id, or a plain name. */
export async function resolveChannel(input: string): Promise<Channel | null> {
  const s = input.trim();
  let id: string | undefined;
  let handle: string | undefined;
  const idMatch = s.match(/(UC[\w-]{22})/);
  if (idMatch) id = idMatch[1];
  else {
    const h = s.match(/@([\w.\-À-ჿ]+)/);
    if (h) handle = h[1];
  }
  if (!id && handle) {
    const r = await yt<any>("channels", { part: "id", forHandle: "@" + handle });
    id = r.items?.[0]?.id;
  }
  if (!id && /youtube\.com\/(c|user)\//.test(s)) {
    const user = s.split(/\/(?:c|user)\//)[1]?.split(/[/?#]/)[0];
    if (user) {
      const r = await yt<any>("channels", { part: "id", forUsername: user });
      id = r.items?.[0]?.id;
      if (!id) handle = user;
    }
  }
  if (!id && /youtu\.?be/.test(s)) {
    const vid = extractVideoId(s);
    if (vid) {
      const [v] = await getVideos([vid]);
      id = v?.channelId;
    }
  }
  if (!id) {
    const r = await yt<any>("search", { part: "snippet", type: "channel", q: handle ?? s, maxResults: 1 });
    id = r.items?.[0]?.id?.channelId;
  }
  if (!id) return null;
  const [c] = await getChannels([id]);
  return c ?? null;
}

/** Newest uploads first. With `since` (ISO time), only videos published after it. */
export async function getUploads(playlistId: string, max = 50, since?: string): Promise<Video[]> {
  const from = since ? Date.parse(since) : 0;
  const ids: string[] = [];
  let pageToken: string | undefined;
  while (ids.length < max) {
    const r = await yt<any>("playlistItems", {
      part: "contentDetails",
      playlistId,
      maxResults: Math.min(50, max - ids.length),
      pageToken,
    });
    const items: any[] = r.items ?? [];
    const recent = items.filter((i) => !from || Date.parse(i.contentDetails?.videoPublishedAt ?? "") >= from);
    ids.push(...recent.map((i) => i.contentDetails?.videoId).filter(Boolean));
    pageToken = r.nextPageToken;
    // The list is only roughly in publish order, so stop at a page with nothing recent, not at the first old video.
    if (!pageToken || !recent.length) break;
  }
  return getVideos(ids);
}

export async function getTrending(regionCode: string, categoryId?: string): Promise<Video[]> {
  const r = await yt<any>("videos", {
    part: "snippet,statistics,contentDetails",
    chart: "mostPopular",
    regionCode,
    videoCategoryId: categoryId,
    maxResults: 50,
  });
  return (r.items ?? []).map(toVideo);
}

export function extractVideoId(input: string): string | null {
  const s = input.trim();
  if (/^[\w-]{11}$/.test(s)) return s;
  const m = s.match(/(?:v=|youtu\.be\/|shorts\/|embed\/|live\/)([\w-]{11})/);
  return m ? m[1] : null;
}

/** YouTube autocomplete suggestions (no API key needed, no quota). */
export async function suggestions(q: string, hl = "ka", gl = "GE"): Promise<string[]> {
  const cacheKey = `suggest:${hl}:${gl}:${q}`;
  const hit = cache.get(cacheKey);
  if (hit && Date.now() - hit.at < TTL) return hit.data as string[];
  try {
    const url = `https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&hl=${hl}&gl=${gl}&q=${encodeURIComponent(q)}`;
    const res = await fetch(url, { cache: "no-store", headers: { "User-Agent": "Mozilla/5.0" } });
    const buf = await res.arrayBuffer();
    const text = new TextDecoder("utf-8").decode(buf);
    const data = JSON.parse(text);
    const list = (Array.isArray(data?.[1]) ? data[1] : []).map((x: unknown) => (Array.isArray(x) ? x[0] : x)).filter((x: unknown) => typeof x === "string") as string[];
    cache.set(cacheKey, { at: Date.now(), data: list });
    return list;
  } catch {
    return [];
  }
}
