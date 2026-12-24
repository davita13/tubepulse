import { bad, handle } from "@/lib/route";
import { LIMITS } from "@/lib/thumbnail-config";
import { requireUser, thumbnailIdeas } from "@/lib/thumbnails";

export async function POST(req: Request) {
  return handle(async () => {
    requireUser(req);
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    const text = (k: "title" | "script" | "template") => (typeof body?.[k] === "string" ? (body[k] as string).trim().slice(0, LIMITS[k]) : "");
    const title = text("title");
    if (!title) bad("ჩაწერეთ ვიდეოს სათაური.");
    return { prompts: await thumbnailIdeas(title, text("script"), text("template")) };
  });
}
