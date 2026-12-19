import { bad, handle, param } from "@/lib/route";
import { trendsReport } from "@/lib/trends";

const TIMES = new Set(["now 7-d", "today 1-m", "today 3-m", "today 12-m", "today 5-y"]);

export async function GET(req: Request) {
  return handle(async () => {
    const keywords = [...new Set(param(req, "q", 300).split(",").map((s) => s.trim()).filter(Boolean))].slice(0, 5);
    if (!keywords.length) bad("ჩაწერე ერთი ან რამდენიმე ფრაზა (მძიმით გამოყოფილი).");
    const geo = param(req, "geo", 2).toUpperCase();
    const time = TIMES.has(param(req, "time", 20)) ? param(req, "time", 20) : "today 12-m";
    const prop = param(req, "prop", 10) === "youtube" ? "youtube" : "";
    return trendsReport({ keywords, geo, time, prop });
  });
}
