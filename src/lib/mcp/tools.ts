// The tools Claude sees. They call the same research functions as the site's pages.
import "server-only";
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { keywordVerdict } from "../analysis";
import { NICHE_ITEMS, nicheVerdict } from "../niche";
import { CATEGORIES, REGIONS, REGIONS_GLOBAL } from "../options";
import { researchKeyword, researchNiche, researchTrending } from "../research";
import { YtError } from "../youtube";

export const INSTRUCTIONS =
  "YouTube research from the user's own site, DG Creator Analytics. Scores are 0-100 estimates made by the site from public YouTube data, not official search volumes. " +
  "keyword_analysis and niche_check share a limit of about 100 YouTube searches a day with the site (keyword_analysis uses 1, niche_check uses 1 per topic), so do not run them in bulk without asking. trending_videos does not use that limit.";

const codes = (list: { code: string }[]) => list.map((r) => r.code) as [string, ...string[]];
const labels = (list: { code: string; label: string }[]) => list.map((r) => `${r.code} = ${r.label}`).join(", ");
const langOf = (code: string) => REGIONS_GLOBAL.find((r) => r.code === code)?.lang;

const searchRegion = z.enum(codes(REGIONS_GLOBAL)).default("GE").describe(`Market to search in: ${labels(REGIONS_GLOBAL)}`);
const watch = (id: string) => `https://www.youtube.com/watch?v=${id}`;
const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true };

/** Runs a tool and turns the site's own errors (quota, bad key) into a message Claude can pass on. */
async function answer(fn: () => Promise<unknown>) {
  try {
    return { content: [{ type: "text" as const, text: JSON.stringify(await fn()) }] };
  } catch (e) {
    if (!(e instanceof YtError)) console.error("MCP tool failed:", e);
    return { isError: true, content: [{ type: "text" as const, text: e instanceof YtError ? e.message : "სერვერზე შეცდომა მოხდა." }] };
  }
}

export function registerTools(server: McpServer) {
  server.registerTool(
    "keyword_analysis",
    {
      title: "ქივორდის ანალიზი",
      description:
        "Scores one YouTube search phrase: demand, competition (higher = harder) and overall (30+ is a green light, 60+ is strong). Also returns related searches, tags of the top videos and the videos that rank now. Uses 1 YouTube search.",
      inputSchema: z.object({
        keyword: z.string().trim().min(1).max(100).describe("The phrase as viewers would type it, in their language"),
        region: searchRegion,
      }),
      annotations: READ_ONLY,
    },
    ({ keyword, region }) =>
      answer(async () => {
        const { report, related, topTags, videos } = await researchKeyword(keyword, { region, lang: langOf(region) });
        const v = keywordVerdict(report.overall);
        return {
          region,
          report,
          verdict: `${v.t}. ${v.d}`,
          related,
          topTags,
          videos: videos.map(({ id, ...x }) => ({ url: watch(id), ...x, thumbnail: undefined })),
        };
      }),
  );

  server.registerTool(
    "niche_check",
    {
      title: "ნიშის შემოწმება",
      description:
        "Checks a YouTube niche from 1-5 of its main topics. Scores 4 of the site's 10 points (0-2 each) from YouTube data: market size, search demand, channel landscape and outlier videos. The other 6 points are in selfAssessment: ask the user to rate each 0-2, then add them to autoTotal and read the result from verdictScale. Uses 1 YouTube search per topic.",
      inputSchema: z.object({
        topics: z.array(z.string().trim().min(1).max(100)).min(1).max(5).describe("Main topics of the niche, as search phrases"),
        region: searchRegion,
      }),
      annotations: READ_ONLY,
    },
    ({ topics, region }) =>
      answer(async () => {
        const { auto, topics: scores, channels, top3Share } = await researchNiche([...new Set(topics)], { region, lang: langOf(region) });
        const points = NICHE_ITEMS.flatMap((i) => (i.auto ? [{ point: i.n, title: i.title, score: auto[i.auto], note: auto.notes[i.auto] }] : []));
        return {
          region,
          autoTotal: points.reduce((s, p) => s + p.score, 0),
          autoPoints: points,
          selfAssessment: NICHE_ITEMS.filter((i) => !i.auto).map((i) => ({ point: i.n, title: i.title, question: i.how })),
          verdictScale: [0, 10, 14].map((from) => ({ from, verdict: `${nicheVerdict(from).t}. ${nicheVerdict(from).d}` })),
          topics: scores.map((s) => ({ ...s, verdict: keywordVerdict(s.overall).t })),
          top3Share,
          channels: channels.map(({ id, best, ...c }) => ({
            url: `https://www.youtube.com/channel/${id}`,
            ...c,
            thumbnail: undefined, // dropped from the JSON: Claude has no use for it
            best: best && { url: watch(best.id), title: best.title, views: best.views, timesMedian: best.ratio },
          })),
        };
      }),
  );

  server.registerTool(
    "trending_videos",
    {
      title: "ტრენდები",
      description: "YouTube's most popular videos in a country right now, with views per day and engagement. This is YouTube's own list, not Google Trends search interest.",
      inputSchema: z.object({
        region: z.enum(codes(REGIONS)).default("GE").describe(`Country: ${labels(REGIONS)}`),
        category: z.enum(CATEGORIES.map(([id]) => id) as [string, ...string[]]).default("").describe(`Category id: ${CATEGORIES.map(([id, l]) => `"${id}" = ${l}`).join(", ")}`),
        limit: z.number().int().min(1).max(50).default(20).describe("How many videos to return"),
      }),
      annotations: READ_ONLY,
    },
    ({ region, category, limit }) =>
      answer(async () => {
        const { videos } = await researchTrending(region, category || undefined);
        return { region, category, videos: videos.slice(0, limit).map(({ id, ...x }, i) => ({ rank: i + 1, url: watch(id), ...x, thumbnail: undefined })) };
      }),
  );
}
