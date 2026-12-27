import { handle } from "@/lib/route";
import { releaseVideo } from "@/lib/studio/cards";
import { requireOwner } from "@/lib/studio/owner";

/** Frees the card for a new upload. The video must already be deleted on YouTube; nothing is deleted there. */
export async function DELETE(req: Request, ctx: RouteContext<"/api/studio/cards/[id]/video">) {
  return handle(async () => {
    requireOwner(req);
    return { card: await releaseVideo((await ctx.params).id) };
  });
}
