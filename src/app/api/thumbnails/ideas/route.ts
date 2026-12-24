import { bad, handle } from "@/lib/route";
import { LIMITS, TITLES } from "@/lib/thumbnail-config";
import { requireUser, titlePrompts } from "@/lib/thumbnails";

export async function POST(req: Request) {
  return handle(async () => {
    requireUser(req);
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    const text = (k: "script" | "template") => (typeof body?.[k] === "string" ? (body[k] as string).trim().slice(0, LIMITS[k]) : "");
    const titles = (Array.isArray(body?.titles) ? body.titles : [])
      .filter((t): t is string => typeof t === "string").map((t) => t.trim().slice(0, LIMITS.title)).filter(Boolean).slice(0, TITLES);
    if (!titles.length) bad("ჩაწერეთ ვიდეოს სათაური.");
    return { prompts: await titlePrompts(titles, text("script"), text("template")) };
  });
}
