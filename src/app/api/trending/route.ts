import { DEFAULT_COUNTRY } from "@/lib/options";
import { handle, param } from "@/lib/route";
import { researchTrending } from "@/lib/research";

export async function GET(req: Request) {
  return handle(async () => {
    const region = (param(req, "region", 2) || DEFAULT_COUNTRY).toUpperCase();
    return researchTrending(region, param(req, "category", 3) || undefined);
  });
}
