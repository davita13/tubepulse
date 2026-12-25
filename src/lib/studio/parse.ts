import "server-only";
import type { z } from "zod";
import { YtError } from "../youtube";

export async function parse<S extends z.ZodType>(req: Request, schema: S): Promise<z.output<S>> {
  const r = schema.safeParse(await req.json().catch(() => null));
  if (!r.success) throw new YtError(r.error.issues[0]?.message ?? "არასწორი მონაცემები.", 400);
  return r.data;
}
