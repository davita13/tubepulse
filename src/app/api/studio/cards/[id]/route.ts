import { z } from "zod";
import { handle } from "@/lib/route";
import { deleteCard, updateCard } from "@/lib/studio/cards";
import { requireOwner } from "@/lib/studio/owner";
import { parse } from "@/lib/studio/parse";
import { patchSchema } from "@/lib/studio/types";
import { TITLES } from "@/lib/thumbnail-config";

const body = patchSchema.extend({ chosen: z.number().int().min(0).max(TITLES - 1).optional() });

export async function PATCH(req: Request, ctx: RouteContext<"/api/studio/cards/[id]">) {
  return handle(async () => {
    requireOwner(req);
    return updateCard((await ctx.params).id, await parse(req, body));
  });
}

export async function DELETE(req: Request, ctx: RouteContext<"/api/studio/cards/[id]">) {
  return handle(async () => {
    requireOwner(req);
    await deleteCard((await ctx.params).id);
    return { ok: true };
  });
}
