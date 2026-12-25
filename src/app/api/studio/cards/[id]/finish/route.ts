import { handle } from "@/lib/route";
import { finishUpload } from "@/lib/studio/cards";
import { requireOwner } from "@/lib/studio/owner";

export async function POST(req: Request, ctx: RouteContext<"/api/studio/cards/[id]/finish">) {
  return handle(async () => {
    requireOwner(req);
    return finishUpload((await ctx.params).id);
  });
}
