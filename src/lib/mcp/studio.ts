// Studio tools for Claude: the saved prompts, video cards, the calendar and uploading to YouTube.
import "server-only";
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { cancelUpload, createCard, drawThumbs, finishUpload, loadStudio, startUpload, updateCard } from "../studio/cards";
import { savePrompt } from "../studio/prompts";
import { channelsOf, findCard, promptsOf, publicCard, readState } from "../studio/store";
import { PROMPT_KINDS, STATUS, missing, patchSchema, statusOf, type Card } from "../studio/types";
import { TITLES } from "../thumbnail-config";
import { reply, answer, type Content } from "./reply";

const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const SITE = host ? `https://${host}` : "http://localhost:3000";

export const STUDIO_INSTRUCTIONS =
  "To prepare and upload a video: 1) start_video_card, which returns the user's saved prompts; 2) write the 3 titles strictly by the title prompt, and the description and keywords strictly by the description prompt, and for each title a caption by the text rules of the thumbnail prompt, then save them with update_video_card; " +
  "3) draw_card_thumbnails, which draws by the thumbnail prompt itself and writes the captions on the images; 4) show the user the titles, thumbnails and description, and agree on the channel, the chosen title and the publish time; 5) upload_video, then finish_video_upload. " +
  "Base everything on the script or on what the user says about the video, never on guesses. A saved prompt is the user's own instruction for that text; if it asks for research, use the keyword tools.";

const cardId = z.string().min(1).max(20).describe("Card id from start_video_card or list_video_cards");
const slot = z.number().int().min(1).max(TITLES);
const WRITE = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false };

/** Cards count titles and thumbnails from 0, people and Claude from 1. */
function view(c: Card) {
  const { titles, thumbs, captions, chosen, ...rest } = c;
  const gaps = missing(c);
  return {
    ...rest,
    status: `${statusOf(c)} (${STATUS[statusOf(c)].label})`,
    options: titles.map((title, i) => ({
      number: i + 1, title, caption: captions?.[i] ?? "", thumbnail: thumbs[i]?.url ?? null, chosen: i === chosen,
      ...(thumbs[i] && thumbs[i].title !== title ? { note: "The title changed after this thumbnail was made" } : {}),
    })),
    ...(gaps.length ? { missingBeforeUpload: gaps } : {}),
    page: `${SITE}/studio?card=${c.id}`,
    ...(c.videoId ? { youtube: `https://www.youtube.com/watch?v=${c.videoId}`, youtubeStudio: `https://studio.youtube.com/video/${c.videoId}/edit` } : {}),
  };
}

const withWarnings = ({ card, warnings }: { card: Card; warnings: string[] }) => ({ card: view(card), ...(warnings.length ? { warnings } : {}) });

export function registerStudioTools(server: McpServer) {
  server.registerTool(
    "get_prompts",
    {
      title: "პრომპტების ბიბლიოთეკა",
      description: "The user's saved prompts for titles, thumbnails and descriptions with keywords. start_video_card returns them too.",
      inputSchema: z.object({}),
      annotations: { ...WRITE, readOnlyHint: true, idempotentHint: true },
    },
    () => answer(async () => promptsOf(await readState())),
  );

  server.registerTool(
    "save_prompt",
    {
      title: "პრომპტის შენახვა",
      description: "Replaces one saved prompt. Use it only when the user gives a new prompt or asks to change one, and save their text word for word. In the thumbnail prompt, {title} and {script} are filled in for each video, and a line that starts with [channel name] applies only to that channel, so set the card's channel before drawing.",
      inputSchema: z.object({ kind: z.enum(PROMPT_KINDS), text: z.string().describe("The full new prompt. An empty text restores the site's default") }),
      annotations: { ...WRITE, destructiveHint: true, idempotentHint: true },
    },
    ({ kind, text }) => answer(async () => ({ saved: kind, text: (await savePrompt(kind, text))[kind] })),
  );

  server.registerTool(
    "list_video_cards",
    {
      title: "ვიდეოების კალენდარი",
      description: "The user's video cards and calendar: what is being filled in, ready, scheduled and published. With an id, returns that card in full. Also lists the connected channels.",
      inputSchema: z.object({ id: cardId.optional() }),
      annotations: { ...WRITE, readOnlyHint: true, idempotentHint: true },
    },
    ({ id }) =>
      answer(async () => {
        const state = await loadStudio();
        const channels = channelsOf(state).map((c) => ({ id: c.id, title: c.title }));
        if (id) return { card: view(publicCard(findCard(state, id))), channels };
        return {
          channels,
          cards: state.cards.map(publicCard).map((c) => ({
            id: c.id, topic: c.topic, title: c.titles[c.chosen] || null, status: statusOf(c), publishAt: c.publishAt, publishedAt: c.publishedAt,
            channelId: c.channelId, missingBeforeUpload: missing(c), page: `${SITE}/studio?card=${c.id}`,
          })),
        };
      }),
  );

  server.registerTool(
    "start_video_card",
    {
      title: "ახალი ვიდეოს ბარათი",
      description: "Creates an empty card for one video and returns the prompts that its titles, thumbnail captions, description and keywords must be written with, plus the connected channels.",
      inputSchema: z.object({ topic: patchSchema.shape.topic.unwrap(), script: patchSchema.shape.script }),
      annotations: WRITE,
    },
    ({ topic, script }) =>
      answer(async () => {
        const card = await createCard({ topic, script });
        const state = await readState();
        const { title, thumbnail, description } = promptsOf(state);
        return { card: view(card), prompts: { titles: title, thumbnailsAndCaptions: thumbnail, descriptionAndKeywords: description }, channels: channelsOf(state).map((c) => ({ id: c.id, title: c.title })) };
      }),
  );

  server.registerTool(
    "update_video_card",
    {
      title: "ბარათის შევსება",
      description:
        "Fills in or changes a card; fields left out stay as they are. If the video is already on YouTube, the change is sent there too, including the title and the publish time, so agree on it with the user first. The title and thumbnail marked as chosen go to YouTube.",
      inputSchema: patchSchema.extend({ id: cardId, chosen: slot.optional().describe("Which title and thumbnail pair to publish, 1-3") }),
      annotations: { ...WRITE, destructiveHint: true, idempotentHint: true, openWorldHint: true },
    },
    ({ id, chosen, ...patch }) => answer(async () => withWarnings(await updateCard(id, { ...patch, ...(chosen ? { chosen: chosen - 1 } : {}) }))),
  );

  server.registerTool(
    "draw_card_thumbnails",
    {
      title: "ბარათის თამბნეილები",
      description:
        "Draws a thumbnail for each title on a card with the user's saved thumbnail prompt. Each image costs the user about $0.05, and drawing can take 1-3 minutes. Draws only the missing ones, unless `only` says which to replace; replace an image only when the user asks.",
      inputSchema: z.object({ id: cardId, only: z.array(slot).min(1).max(TITLES).optional().describe("Title numbers whose thumbnails to draw again") }),
      annotations: { ...WRITE, openWorldHint: true },
    },
    ({ id, only }) =>
      reply(async () => {
        const { images, ...changed } = await drawThumbs(id, only?.map((n) => n - 1));
        return [
          { type: "text", text: JSON.stringify({ drawn: images.map((i) => i.index + 1), ...withWarnings(changed) }) },
          ...images.map((i): Content => ({ type: "image", data: i.preview, mimeType: "image/jpeg" })),
        ];
      }),
  );

  server.registerTool(
    "upload_video",
    {
      title: "ვიდეოს ატვირთვა",
      description:
        "Starts uploading the rendered video file of a complete card to the user's YouTube channel. Call it only after the user has approved the channel, title, thumbnail and publish time. " +
        "If you can run commands where the file is, send it with the returned command. If you cannot reach the file, give the user the page link instead: they pick the file there and the site uploads it. Either way the video stays private until finish_video_upload sets the schedule. " +
        "If the card's earlier video was deleted on YouTube, the same card takes a new one, with its titles and thumbnails; the user does this on the page with the button „ახალი ვიდეოს ატვირთვა“.",
      inputSchema: z.object({
        id: cardId,
        fileSize: z.number().int().positive().optional().describe("Exact size of the file in bytes. Leave out if you cannot reach the file"),
      }),
      annotations: { ...WRITE, openWorldHint: true },
    },
    ({ id, fileSize }) =>
      answer(async () => {
        const page = `${SITE}/studio?card=${id}`;
        if (!fileSize) {
          const card = publicCard(findCard(await readState(), id));
          return { card: view(card), next: `Ask the user to open ${page}, sign in and choose the video file there. Nothing has been uploaded yet.` };
        }
        const { uploadUrl } = await startUpload(id, { size: fileSize, type: "video/*" }, SITE);
        return {
          command: `curl -sS -X PUT -H 'Content-Type: video/*' --upload-file 'PATH_TO_VIDEO' '${uploadUrl}'`,
          next: "Run the command with the real path, then call finish_video_upload. The address is a one-time key to this upload, so keep it out of your reply.",
          otherwise: `If the command cannot reach YouTube, the user can choose the file at ${page}`,
        };
      }),
  );

  server.registerTool(
    "finish_video_upload",
    {
      title: "ატვირთვის დასრულება",
      description:
        "Checks that YouTube has received the whole file, then sets the thumbnail, texts and publish time. Without a publish time the video stays private. Safe to repeat, for example to send the card to YouTube again after a warning. With cancel, forgets an upload that did not finish.",
      inputSchema: z.object({ id: cardId, cancel: z.boolean().default(false) }),
      annotations: { ...WRITE, idempotentHint: true, openWorldHint: true },
    },
    ({ id, cancel }) =>
      answer(async () => {
        if (cancel) return { cancelled: true, card: view(await cancelUpload(id)) };
        const r = await finishUpload(id);
        return r.done
          ? { done: true, ...withWarnings(r), abTest: `YouTube has no API for A/B tests, so only the chosen title and thumbnail are set. Tell the user this, and that ${SITE}/studio?card=${id} has all 3 titles and thumbnails ready to copy into YouTube Studio on a computer (A/B Testing, then Title and thumbnail). YouTube does not test private videos. Changing the title or thumbnail during a test stops it.` }
          : { done: false, receivedBytes: r.received, totalBytes: r.size, next: "The file has not fully arrived. Let the running upload finish, or cancel and start again with upload_video." };
      }),
  );
}
