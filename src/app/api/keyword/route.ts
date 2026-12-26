import { toPeriod } from "@/lib/options";
import { bad, handle, param } from "@/lib/route";
import { researchKeyword } from "@/lib/research";

export async function GET(req: Request) {
  return handle(async () => {
    const q = param(req, "q", 100);
    if (!q) bad("ჩაწერეთ საკვანძო სიტყვა.");
    return researchKeyword(q, { region: param(req, "region", 3), lang: param(req, "lang", 5), period: toPeriod(param(req, "period", 5)) });
  });
}
