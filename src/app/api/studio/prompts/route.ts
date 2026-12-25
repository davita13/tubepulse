import { z } from "zod";
import { handle } from "@/lib/route";
import { requireOwner } from "@/lib/studio/owner";
import { parse } from "@/lib/studio/parse";
import { savePrompt } from "@/lib/studio/prompts";
import { PROMPT_KINDS } from "@/lib/studio/types";

const body = z.object({ kind: z.enum(PROMPT_KINDS), text: z.string() });

export async function PUT(req: Request) {
  return handle(async () => {
    requireOwner(req);
    const { kind, text } = await parse(req, body);
    return { prompts: await savePrompt(kind, text) };
  });
}
