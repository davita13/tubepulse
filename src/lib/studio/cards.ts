// What can be done with video cards. The studio page and the MCP tools both go through here.
import "server-only";
import { randomUUID } from "node:crypto";
import { del } from "@vercel/blob";
import { captionImage } from "../thumbnail-caption";
import { TITLES } from "../thumbnail-config";
import { imageStoreReady, storeImage, type StoredImage } from "../thumbnail-store";
import { thumbnailImage, titlePrompts } from "../thumbnails";
import { YtError } from "../youtube";
import { changeState, findCard, promptsOf, publicCard, readState, refreshTokenOf, type State, type StoredCard } from "./store";
import { missing, promptChannels, promptFor, type Card, type Patch, type Thumb } from "./types";
import { VIDEO_FIELDS, channelToken, openUpload, publicVideos, setThumbnail, updateVideo, uploadProgress, videoExists, type VideoField } from "./youtube";

const bad = (message: string): never => { throw new YtError(message, 400); };
const message = (e: unknown) => {
  if (e instanceof YtError) return e.message;
  console.error("studio:", e);
  return "სერვერზე შეცდომა მოხდა.";
};

type FullPatch = Patch & { chosen?: number };

function apply(s: State, c: StoredCard, p: FullPatch) {
  if (p.channelId && !s.channels[p.channelId]) bad("ეს არხი დაკავშირებული არ არის.");
  if (p.channelId !== undefined && p.channelId !== c.channelId && (c.videoId || c.upload)) bad("ვიდეო უკვე იტვირთება ან ატვირთულია, ამიტომ არხს ვეღარ შეცვლით.");
  if (p.publishAt !== undefined) {
    p.publishAt = p.publishAt && new Date(p.publishAt).toISOString();
    if (p.publishAt !== c.publishAt) {
      if (c.publishedAt) bad("ვიდეო უკვე გამოქვეყნებულია.");
      if (p.publishAt && Date.parse(p.publishAt) <= Date.now()) bad("გამოქვეყნების დრო მომავალში უნდა იყოს.");
    }
  }
  const titles = p.titles && Array.from({ length: TITLES }, (_, i) => p.titles![i] ?? "");
  const captions = p.captions && Array.from({ length: TITLES }, (_, i) => p.captions![i] ?? "");
  const chosen = p.chosen ?? c.chosen;
  if (c.videoId && !(titles ?? c.titles)[chosen]) bad("ატვირთულ ვიდეოს სათაური უნდა ჰქონდეს.");
  Object.assign(c, Object.fromEntries(Object.entries({ ...p, titles, captions }).filter(([, v]) => v !== undefined)), { updatedAt: new Date().toISOString() });
}

export async function createCard(p: Patch & { topic: string }): Promise<Card> {
  return changeState((s) => {
    const now = new Date().toISOString();
    const channels = Object.keys(s.channels);
    const card: StoredCard = {
      id: randomUUID().slice(0, 8), createdAt: now, updatedAt: now, topic: p.topic, script: "", titles: Array(TITLES).fill(""), chosen: 0,
      thumbs: Array(TITLES).fill(null), description: "", keywords: [], category: "27", madeForKids: false, syntheticMedia: false,
      channelId: channels.length === 1 ? channels[0] : null, publishAt: null,
    };
    apply(s, card, p);
    s.cards.unshift(card);
    return publicCard(card);
  });
}

type Changed = { card: Card; warnings: string[] };

/** Sends the changed fields of an uploaded video to YouTube. Problems come back as text: the card itself is already saved. */
async function push(s: State, c: StoredCard, fields: VideoField[], thumb: Thumb | null): Promise<string[]> {
  if (!fields.length && !thumb) return [];
  let token: string;
  try {
    token = await channelToken(refreshTokenOf(s, c.channelId));
  } catch (e) {
    return [message(e)];
  }
  const jobs = [...(thumb ? [() => setThumbnail(token, c.videoId!, thumb.url)] : []), ...(fields.length ? [() => updateVideo(token, c, fields)] : [])];
  const warnings: string[] = [];
  for (const job of jobs) await job().catch((e) => warnings.push(message(e)));
  return [...new Set(warnings)]; // a deleted video fails every job in the same way
}

export async function updateCard(id: string, patch: FullPatch): Promise<Changed> {
  const { before, card, state } = await changeState((state) => {
    const card = findCard(state, id);
    const before = structuredClone(card);
    apply(state, card, { ...patch });
    return { before, card, state };
  });
  const recaption = card.thumbs.flatMap((t, i) => (t && captionOf(card, i) !== captionOf(before, i) ? [i] : []));
  if (recaption.length) {
    // The card goes to YouTube below with its other changes; saveThumbs sends the new image.
    const { made, warnings } = await recaptioned(card, recaption);
    const saved = made.size ? await saveThumbs(id, made) : { card: publicCard(card), warnings: [] };
    return { card: saved.card, warnings: [...warnings, ...saved.warnings, ...(await pushChanges(state, before, card))] };
  }
  return { card: publicCard(card), warnings: await pushChanges(state, before, card) };
}

const captionOf = (c: StoredCard, i: number) => c.captions?.[i] ?? "";

/** Writes the captions again on the images without text that were kept for this. */
async function recaptioned(card: StoredCard, which: number[]) {
  const made = new Map<number, Thumb>(), warnings: string[] = [];
  await Promise.all(which.map(async (i) => {
    const thumb = card.thumbs[i]!, text = captionOf(card, i);
    try {
      let url = thumb.base;
      if (text) {
        const res = await fetch(thumb.base, { signal: AbortSignal.timeout(20_000) });
        if (!res.ok) throw new YtError("სურათი ვერ ჩაიტვირთა.", 502);
        ({ url } = await storeImage(await captionImage(Buffer.from(await res.arrayBuffer()), text)));
      }
      made.set(i, { ...thumb, url });
    } catch (e) { warnings.push(`წარწერა ${i + 1}: ${message(e)}`); }
  }));
  return { made, warnings };
}

async function pushChanges(state: State, before: StoredCard, card: StoredCard): Promise<string[]> {
  if (!card.videoId) return [];
  const view = (c: StoredCard): Record<VideoField, unknown> => ({ ...c, title: c.titles[c.chosen] });
  const [a, b] = [view(before), view(card)];
  const fields = VIDEO_FIELDS.filter((f) => JSON.stringify(a[f]) !== JSON.stringify(b[f]));
  const thumb = card.thumbs[card.chosen];
  return push(state, card, fields, thumb && thumb.url !== before.thumbs[before.chosen]?.url ? thumb : null);
}

export async function deleteCard(id: string) {
  const card = await changeState((s) => {
    const c = findCard(s, id);
    s.cards = s.cards.filter((x) => x !== c);
    return c;
  });
  await discard(card.thumbs);
}

/** Removes images that no card uses any more. A leftover file does no harm, so a failure is only logged. */
async function discard(thumbs: (Thumb | null)[], keep: string[] = []) {
  const urls = [...new Set(thumbs.flatMap((t) => (t ? [t.url, t.base] : [])))].filter((u) => !keep.includes(u));
  if (urls.length) await del(urls).catch((e) => console.error("studio: old thumbnails not deleted", e));
}

async function saveThumbs(id: string, made: Map<number, Thumb>, clearCaptions = false): Promise<Changed> {
  const { old, card, state } = await changeState((state) => {
    const card = findCard(state, id);
    const old = [...made.keys()].map((i) => card.thumbs[i]);
    for (const [i, t] of made) card.thumbs[i] = t;
    if (clearCaptions && card.captions) card.captions = card.captions.map((x, i) => (made.has(i) ? "" : x));
    card.updatedAt = new Date().toISOString();
    return { old, card, state };
  });
  await discard(old, [...made.values()].flatMap((t) => [t.url, t.base]));
  const thumb = made.get(card.chosen);
  return { card: publicCard(card), warnings: card.videoId && thumb ? await push(state, card, [], thumb) : [] };
}

/** Draws one image per title with the saved thumbnail prompt. Each image costs money, so only the asked or missing ones are drawn. */
export async function drawThumbs(id: string, which?: number[]): Promise<Changed & { images: (StoredImage & { index: number })[] }> {
  if (!imageStoreReady()) throw new YtError("სურათების საცავი ჯერ არ არის მიერთებული: Vercel → Storage → Blob (public).", 500);
  const state = await readState();
  const card = findCard(state, id);
  const todo = [...new Set(which ?? card.titles.flatMap((t, i) => (t && !card.thumbs[i] ? [i] : [])))].filter((i) => card.titles[i]);
  if (!card.titles.some(Boolean)) bad("ჯერ სათაურები ჩაწერეთ: თამბნეილი სათაურის მიხედვით იხატება.");
  if (!todo.length) bad("ყველა სათაურს უკვე აქვს თამბნეილი. ახლის დასახატად მიუთითეთ, რომელი შეიცვალოს.");
  const filled = card.titles.flatMap((t, i) => (t ? [i] : []));
  const prompt = promptsOf(state).thumbnail;
  const named = promptChannels(prompt), channel = card.channelId ? (state.channels[card.channelId]?.title ?? "") : "";
  if (named.length && !channel) bad(`ჯერ ბარათზე არხი აირჩიეთ: თამბნეილის პრომპტში ${named.join(" და ")} სხვადასხვა ფერებითაა.`);
  const template = promptFor(prompt, channel);
  const withScript = /\{script\}/i.test(template) || !card.script ? template : `${template}\nრა ხდება ვიდეოში: {script}`;
  const prompts = await titlePrompts(filled.map((i) => card.titles[i]), card.script, withScript);
  const results = await Promise.allSettled(todo.map(async (i) => ({ index: i, ...(await storeWithCaption(await thumbnailImage(prompts[filled.indexOf(i)], 200_000), captionOf(card, i))) })));
  const images = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
  const failed = results.flatMap((r, n) => (r.status === "rejected" ? [`თამბნეილი ${todo[n] + 1}: ${message(r.reason)}`] : []));
  if (!images.length) throw new YtError(failed.join(" "), 502);
  const saved = await saveThumbs(id, new Map(images.map((x) => [x.index, { url: x.url, base: x.base, title: card.titles[x.index] }])));
  return { ...saved, images, warnings: [...failed, ...saved.warnings] };
}

/** Keeps the image without text too, so that the caption can be changed later without drawing again. */
async function storeWithCaption(image: Buffer, caption: string): Promise<StoredImage & { base: string }> {
  const plain = await storeImage(image);
  if (!caption) return { ...plain, base: plain.url };
  try {
    return { ...(await storeImage(await captionImage(image, caption))), base: plain.url };
  } catch (e) {
    console.error("studio: caption failed", e); // the drawn image is already paid for
    return { ...plain, base: plain.url };
  }
}

/** Saves the user's own picture, without a caption. */
export async function replaceThumb(id: string, index: number, image: Buffer): Promise<Changed> {
  const card = findCard(await readState(), id);
  const { url } = await storeImage(image).catch((e) => {
    console.error("studio: image not stored", e);
    throw new YtError("სურათი ვერ შეინახა. სცადეთ JPG ან PNG ფაილი.", 400);
  });
  return saveThumbs(id, new Map([[index, { url, base: url, title: card.titles[index] }]]), true);
}

/** Lets a card take a new video after its old one was deleted on YouTube. Titles, thumbnails and texts stay. */
export async function releaseVideo(id: string): Promise<Card> {
  const state = await readState();
  const { videoId, channelId } = findCard(state, id);
  if (videoId && (await videoExists(await channelToken(refreshTokenOf(state, channelId)), videoId)))
    bad("ვიდეო YouTube-ზე ისევ არის. ჯერ YouTube Studio-ში წაშალეთ. თუ ახლახან წაშალეთ, რამდენიმე წუთში სცადეთ.");
  return changeState((s) => {
    const c = findCard(s, id);
    if (videoId && c.videoId === videoId) {
      delete c.videoId;
      delete c.publishedAt;
      if (c.publishAt && Date.parse(c.publishAt) <= Date.now()) c.publishAt = null;
      c.updatedAt = new Date().toISOString();
    }
    return publicCard(c);
  });
}

/** Checks the card and returns the one-time address that the video file is sent to. */
export async function startUpload(id: string, file: { size: number; type: string }, origin: string) {
  if (findCard(await readState(), id).videoId) await releaseVideo(id);
  const state = await readState();
  const card = findCard(state, id);
  const gaps = missing(card);
  if (gaps.length) bad(`ატვირთვამდე შესავსებია: ${gaps.join(", ")}.`);
  if (card.publishAt && Date.parse(card.publishAt) <= Date.now()) bad("გამოქვეყნების დრო უკვე გავიდა. აირჩიეთ ახალი დრო.");
  const uploadUrl = await openUpload(await channelToken(refreshTokenOf(state, card.channelId)), card, file, origin);
  const saved = await changeState((s) => {
    const c = findCard(s, id);
    c.upload = { size: file.size, startedAt: new Date().toISOString(), uri: uploadUrl };
    return publicCard(c);
  });
  return { uploadUrl, card: saved };
}

/** Asks YouTube whether the file has arrived. Once it has, sets the thumbnail, the texts and the date. Safe to repeat. */
export async function finishUpload(id: string): Promise<(Changed & { done: true }) | { done: false; received: number; size: number }> {
  const card = findCard(await readState(), id);
  if (!card.videoId) {
    if (!card.upload) bad("ამ ბარათზე ატვირთვა არ დაწყებულა.");
    const { uri, size } = card.upload!;
    const p = await uploadProgress(uri, size);
    if ("received" in p) return { done: false, received: p.received, size };
    if ("expired" in p) {
      await changeState((s) => { const c = findCard(s, id); if (c.upload?.uri === uri) delete c.upload; });
      throw new YtError("ატვირთვის მისამართს ვადა გაუვიდა. დაიწყეთ ატვირთვა თავიდან.", 410);
    }
    await changeState((s) => { const c = findCard(s, id); c.videoId = p.videoId; delete c.upload; });
  }
  const state = await readState();
  const fresh = findCard(state, id);
  return { done: true, card: publicCard(fresh), warnings: await push(state, fresh, VIDEO_FIELDS, fresh.thumbs[fresh.chosen]) };
}

export async function cancelUpload(id: string): Promise<Card> {
  return changeState((s) => { const c = findCard(s, id); delete c.upload; return publicCard(c); });
}

let checkedAt = 0;

/** The studio's data, after noting which uploaded videos have gone public since the last look. */
export async function loadStudio(): Promise<State> {
  const state = await readState();
  const waiting = state.cards.filter((c) => c.videoId && !c.publishedAt && (!c.publishAt || Date.parse(c.publishAt) <= Date.now()));
  if (!waiting.length || Date.now() - checkedAt < 120_000) return state;
  checkedAt = Date.now();
  const live = new Map<string, string>();
  for (const channelId of new Set(waiting.map((c) => c.channelId))) {
    try {
      const ids = waiting.flatMap((c) => (c.channelId === channelId ? [c.videoId!] : []));
      for (const [v, at] of await publicVideos(await channelToken(refreshTokenOf(state, channelId)), ids)) live.set(v, at);
    } catch (e) {
      message(e); // the list is still useful without this check
    }
  }
  if (!live.size) return state;
  return changeState((s) => {
    for (const c of s.cards) if (c.videoId && live.has(c.videoId)) c.publishedAt ??= live.get(c.videoId);
    return s;
  });
}
