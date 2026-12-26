import { toPeriod } from "@/lib/options";
import { bad, handle, param } from "@/lib/route";
import { researchNiche } from "@/lib/research";

export async function GET(req: Request) {
  return handle(async () => {
    const topics = param(req, "topics", 400).split(/[,\n]/).map((s) => s.trim()).filter(Boolean).slice(0, 5);
    if (!topics.length) bad("ჩაწერეთ მინიმუმ ერთი თემა.");
    return researchNiche(topics, { region: param(req, "region", 3), lang: param(req, "lang", 5), period: toPeriod(param(req, "period", 5)) });
  });
}
