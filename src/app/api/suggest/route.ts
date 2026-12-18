import { handle, param } from "@/lib/route";
import { suggestions } from "@/lib/youtube";

export async function GET(req: Request) {
  return handle(async () => {
    const q = param(req, "q", 100);
    if (!q) return { suggestions: [] };
    return { suggestions: await suggestions(q, param(req, "hl", 5) || "ka", param(req, "gl", 2) || "GE") };
  });
}
