import { z } from "zod";
import { oauthConfig } from "@/lib/google";
import { handle } from "@/lib/route";
import { cancelUpload, startUpload } from "@/lib/studio/cards";
import { requireOwner } from "@/lib/studio/owner";
import { parse } from "@/lib/studio/parse";

const body = z.object({ size: z.number().int().positive(), type: z.string().regex(/^video\/[\w.+-]+$/).catch("video/*") });

export async function POST(req: Request, ctx: RouteContext<"/api/studio/cards/[id]/upload">) {
  return handle(async () => {
    requireOwner(req);
    return startUpload((await ctx.params).id, await parse(req, body), oauthConfig(req).origin);
  });
}

export async function DELETE(req: Request, ctx: RouteContext<"/api/studio/cards/[id]/upload">) {
  return handle(async () => {
    requireOwner(req);
    return { card: await cancelUpload((await ctx.params).id) };
  });
}
