import { bad, fail } from "@/lib/route";
import { LIMITS } from "@/lib/thumbnail-config";
import { imageType, requireUser, thumbnailImage } from "@/lib/thumbnails";

/** One image per request: three together could pass Vercel's 4.5 MB response limit. */
export async function POST(req: Request) {
  try {
    requireUser(req);
    const body = (await req.json().catch(() => null)) as { prompt?: unknown } | null;
    const prompt = typeof body?.prompt === "string" ? body.prompt.trim().slice(0, LIMITS.prompt) : "";
    if (!prompt) bad("სურათის აღწერა ცარიელია.");
    const image = await thumbnailImage(prompt);
    return new Response(image, { headers: { "content-type": imageType(image), "cache-control": "no-store" } });
  } catch (e) {
    return fail(e);
  }
}
