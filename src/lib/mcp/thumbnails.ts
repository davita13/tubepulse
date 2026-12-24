// Thumbnails for Claude: the same generator as the /thumbnails page, plus storage, because a chat
// has no page to download from. Full-size files go to Vercel Blob; the chat gets links and previews.
import "server-only";
import { put } from "@vercel/blob";
import sharp from "sharp";
import { DEFAULT_TEMPLATE } from "../thumbnail-config";
import { HEIGHT, WIDTH, thumbnailIdeas, thumbnailImage } from "../thumbnails";
import { YtError } from "../youtube";

const KEEP_DAYS = 30;
/** Claude gives up on a tool call after 240 seconds, so drawing has to end earlier. */
const DRAW_MS = 200_000;

export type Thumbnail = { url: string; downloadUrl: string; preview: string };

async function store(image: Buffer): Promise<Thumbnail> {
  const full = await sharp(image).resize(WIDTH, HEIGHT, { fit: "cover" }).jpeg({ quality: 92 }).toBuffer();
  const [blob, preview] = await Promise.all([
    put("thumbnails/thumbnail.jpg", full, { access: "public", addRandomSuffix: true, contentType: "image/jpeg", ttlDays: KEEP_DAYS }),
    sharp(full).resize(640).jpeg({ quality: 72 }).toBuffer(),
  ]);
  return { url: blob.url, downloadUrl: blob.downloadUrl, preview: preview.toString("base64") };
}

/** Draws up to `count` variants. One failed variant doesn't lose the others, which are already paid for. */
export async function createThumbnails(input: { title: string; script: string; style?: string; count: number }) {
  // Checked before drawing: without storage the paid images would be lost.
  if (!process.env.BLOB_STORE_ID && !process.env.BLOB_READ_WRITE_TOKEN)
    throw new YtError("სურათების საცავი ჯერ არ არის მიერთებული: Vercel → Storage → Blob (public).", 500);
  const template = input.style ? `თემა: {title}\nრა ხდება ვიდეოში: {script}\n${input.style}` : DEFAULT_TEMPLATE;
  const prompts = (await thumbnailIdeas(input.title, input.script, template)).slice(0, input.count);
  const results = await Promise.allSettled(prompts.map(async (p) => store(await thumbnailImage(p, DRAW_MS))));
  const images = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
  const errors = results.flatMap((r) => (r.status === "rejected" ? [r.reason as unknown] : []));
  for (const e of errors) if (!(e instanceof YtError)) console.error("MCP thumbnail failed:", e);
  if (!images.length) throw errors[0];
  return { images, errors: errors.map((e) => (e instanceof YtError ? e.message : "სურათი ვერ შეინახა.")), keepDays: KEEP_DAYS };
}
