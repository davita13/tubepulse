// The tools Claude sees. They call the same research functions as the site's pages.
import "server-only";
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { keywordVerdict } from "../analysis";
import { NICHE_ITEMS, nicheVerdict } from "../niche";
import { CATEGORIES, DEFAULT_COUNTRY, DEFAULT_PERIOD, DEFAULT_REGION, PERIODS, REGIONS, REGIONS_GLOBAL, type PeriodId } from "../options";
import { researchKeyword, researchNiche, researchTrending } from "../research";
import { LIMITS, VARIANTS } from "../thumbnail-config";
import { promptsOf, readState, storeReady } from "../studio/store";
import { promptChannels, promptFor } from "../studio/types";
import { answer, reply, type Content } from "./reply";
import { STUDIO_INSTRUCTIONS, registerStudioTools } from "./studio";
import { createThumbnails } from "./thumbnails";

export const INSTRUCTIONS =
  "YouTube research, thumbnails and video uploads from the user's own site, DG Creator Analytics. Scores are 0-100 estimates made by the site from public YouTube data, not official search volumes. " +
  "keyword_analysis and niche_check share a limit of about 100 YouTube searches a day with the site (keyword_analysis uses 1, niche_check uses 1 per topic), so do not run them in bulk without asking. trending_videos does not use that limit. " +
  "create_thumbnails spends the user's money on every call: use it only when they ask for thumbnails, and do not repeat a call without asking. For a video that has a card, use draw_card_thumbnails instead. " +
  STUDIO_INSTRUCTIONS;

const codes = (list: { code: string }[]) => list.map((r) => r.code) as [string, ...string[]];
const labels = (list: { code: string; label: string }[]) => list.map((r) => `${r.code} = ${r.label}`).join(", ");
const langOf = (code: string) => REGIONS_GLOBAL.find((r) => r.code === code)?.lang;

const searchRegion = z.enum(codes(REGIONS_GLOBAL)).default(DEFAULT_REGION).describe(`Market to search in: ${labels(REGIONS_GLOBAL)}`);
const searchPeriod = z.enum(PERIODS.map((p) => p.id) as [PeriodId, ...PeriodId[]]).default(DEFAULT_PERIOD)
  .describe(`Only count videos published in this period: ${PERIODS.map((p) => `${p.id} = ${p.label}`).join(", ")}. Keep the 1-year default unless the user asks for another period`);
const watch = (id: string) => `https://www.youtube.com/watch?v=${id}`;
const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true };

/** The studio may not be set up yet, and thumbnails have to work without it. */
async function savedTemplate(channel?: string) {
  if (!storeReady()) return undefined;
  const prompt = promptsOf(await readState()).thumbnail;
  return promptFor(prompt, channel ?? promptChannels(prompt)[0] ?? "");
}

export function registerTools(server: McpServer) {
  registerStudioTools(server);

  server.registerTool(
    "keyword_analysis",
    {
      title: "ქივორდის ანალიზი",
      description:
        "Scores one YouTube search phrase: demand, competition (higher = harder) and overall (30+ is a green light, 60+ is strong). Also returns related searches, tags of the top videos and the videos that rank now. Uses 1 YouTube search.",
      inputSchema: z.object({
        keyword: z.string().trim().min(1).max(100).describe("The phrase as viewers would type it, in their language"),
        region: searchRegion,
        period: searchPeriod,
      }),
      annotations: READ_ONLY,
    },
    ({ keyword, region, period }) =>
      answer(async () => {
        const { report, related, topTags, videos } = await researchKeyword(keyword, { region, lang: langOf(region), period });
        const v = keywordVerdict(report.overall);
        return {
          region,
          period,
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
        period: searchPeriod,
      }),
      annotations: READ_ONLY,
    },
    ({ topics, region, period }) =>
      answer(async () => {
        const { auto, topics: scores, channels, top3Share } = await researchNiche([...new Set(topics)], { region, lang: langOf(region), period });
        const points = NICHE_ITEMS.flatMap((i) => (i.auto ? [{ point: i.n, title: i.title, score: auto[i.auto], note: auto.notes[i.auto] }] : []));
        return {
          region,
          period,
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
        region: z.enum(codes(REGIONS)).default(DEFAULT_COUNTRY).describe(`Country: ${labels(REGIONS)}`),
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

  server.registerTool(
    "create_thumbnails",
    {
      title: "თამბნეილების შექმნა",
      description:
        `Draws 1-${VARIANTS} different YouTube thumbnail images (1280x720 JPEG, no text on them) for a video. Each image costs the user about $0.05, and drawing can take 1-3 minutes. Returns previews and download links; always give the user the links, as they stop working after 30 days.`,
      inputSchema: z.object({
        title: z.string().trim().min(1).max(LIMITS.title).describe("The video title"),
        script: z.string().trim().max(LIMITS.script).default("").describe("2-3 sentences: what happens in the video and its main moment"),
        style: z.string().trim().max(LIMITS.template).optional().describe("The user's own style instructions or prompt template, if they gave any. Leave out to use the thumbnail prompt saved on the site"),
        channel: z.string().trim().max(100).optional().describe("Name of the YouTube channel the video is for. The saved prompt can hold different colors for each channel; left out, the first one in it is used"),
        variants: z.number().int().min(1).max(VARIANTS).default(VARIANTS).describe("How many images to draw"),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    },
    ({ title, script, style, channel, variants }) =>
      reply(async () => {
        const { images, errors, keepDays } = await createThumbnails({ title, script, template: style ? undefined : await savedTemplate(channel), style, count: variants });
        const links = images.map(({ url, downloadUrl }, i) => ({ variant: i + 1, url, downloadUrl }));
        return [
          { type: "text", text: JSON.stringify({ images: links, linksExpireAfterDays: keepDays, ...(errors.length ? { failed: errors } : {}) }) },
          ...images.map((i): Content => ({ type: "image", data: i.preview, mimeType: "image/jpeg" })),
        ];
      }),
  );
}
