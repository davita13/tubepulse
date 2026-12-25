import { handle } from "@/lib/route";
import { createCard } from "@/lib/studio/cards";
import { requireOwner } from "@/lib/studio/owner";
import { parse } from "@/lib/studio/parse";
import { patchSchema } from "@/lib/studio/types";

export async function POST(req: Request) {
  return handle(async () => {
    requireOwner(req);
    return { card: await createCard(await parse(req, patchSchema.required({ topic: true }))) };
  });
}
