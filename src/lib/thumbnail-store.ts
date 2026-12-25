// Keeps finished thumbnails in the public Vercel Blob store, so that chats, cards and YouTube can use them by link.
import "server-only";
import { put } from "@vercel/blob";
import sharp from "sharp";
import { HEIGHT, WIDTH } from "./thumbnails";

/** `preview` is a small base64 JPEG for showing in a chat. */
export type StoredImage = { url: string; downloadUrl: string; preview: string };

export const imageStoreReady = () => !!(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN);

export async function storeImage(image: Buffer, ttlDays?: number): Promise<StoredImage> {
  const full = await sharp(image).rotate().resize(WIDTH, HEIGHT, { fit: "cover" }).jpeg({ quality: 92 }).toBuffer();
  const [blob, preview] = await Promise.all([
    put("thumbnails/thumbnail.jpg", full, { access: "public", addRandomSuffix: true, contentType: "image/jpeg", ...(ttlDays ? { ttlDays } : {}) }),
    sharp(full).resize(640).jpeg({ quality: 72 }).toBuffer(),
  ]);
  return { url: blob.url, downloadUrl: blob.downloadUrl, preview: preview.toString("base64") };
}
