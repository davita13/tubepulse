import { z } from "zod";
import { bad, handle, param } from "@/lib/route";
import { drawThumbs, replaceThumb } from "@/lib/studio/cards";
import { requireOwner } from "@/lib/studio/owner";
import { parse } from "@/lib/studio/parse";
import { TITLES } from "@/lib/thumbnail-config";

const index = z.number().int().min(0).max(TITLES - 1);

/** Draws the missing thumbnails, or the ones listed in `which`. */
export async function POST(req: Request, ctx: RouteContext<"/api/studio/cards/[id]/thumbnails">) {
  return handle(async () => {
    requireOwner(req);
    const { which } = await parse(req, z.object({ which: z.array(index).optional() }));
    const { card, warnings } = await drawThumbs((await ctx.params).id, which);
    return { card, warnings };
  });
}

/** Replaces one thumbnail with the image in the body. */
export async function PUT(req: Request, ctx: RouteContext<"/api/studio/cards/[id]/thumbnails">) {
  return handle(async () => {
    requireOwner(req);
    const i = index.safeParse(Number(param(req, "i") || NaN));
    const image = Buffer.from(await req.arrayBuffer());
    if (!i.success || !image.length) bad("სურათი ცარიელია.");
    return replaceThumb((await ctx.params).id, i.data!, image, param(req, "captioned") === "1");
  });
}
