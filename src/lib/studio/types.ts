// Shared by the server, the MCP tools and the studio page.
import { z } from "zod";
import { CATEGORIES } from "../options";
import { DEFAULT_TEMPLATE, LIMITS, TITLES } from "../thumbnail-config";

/** YouTube's own limits, except PROMPT and TOPIC, which are ours. */
export const MAX = { title: 100, descriptionBytes: 5000, tagChars: 500, topic: 150, script: LIMITS.script, prompt: 20_000, thumbnailPrompt: 8000, caption: 60 };

export const PROMPT_KINDS = ["title", "thumbnail", "description"] as const;
export type PromptKind = (typeof PROMPT_KINDS)[number];
export type Prompts = Record<PromptKind, string>;
export const PROMPT_LABELS: Prompts = { title: "სათაურის პრომპტი", thumbnail: "თამბნეილის პრომპტი", description: "აღწერისა და keyword-ების პრომპტი" };
export const promptMax = (k: PromptKind) => (k === "thumbnail" ? MAX.thumbnailPrompt : MAX.prompt);

export const DEFAULT_PROMPTS: Prompts = {
  title: `დაწერე ზუსტად 3 სათაური ვიდეოს სკრიპტის ენაზე, თითო სხვა მიდგომით:
1. ცნობისმოყვარეობა: თემა ნაცნობია, აკლია ერთი მნიშვნელოვანი დეტალი.
2. რიცხვი: მხოლოდ ის ციფრი ან ფაქტი, რომელიც სკრიპტში რეალურად არის.
3. კონტრასტი: მოლოდინი და რეალობა ან ორი ალტერნატივა.
თითო სათაური 60 სიმბოლომდე, მთავარი აზრი პირველ 40 სიმბოლოში. ვიდეო ყველა დაპირებას უნდა ასრულებდეს.`,
  thumbnail: DEFAULT_TEMPLATE,
  description: `დაწერე SEO აღწერა ვიდეოს ენაზე:
1. პირველი 125 სიმბოლო: მთავარი საძიებო ფრაზა და რას მიიღებს მაყურებელი.
2. 2-3 მოკლე აბზაცი ვიდეოს შინაარსზე, ბუნებრივი ენით.
3. თავები 0:00-დან, მხოლოდ თუ ზუსტი დროები ცნობილია.
4. ბოლოს 3-5 ჰეშთეგი.
keyword-ები: 8-15 ფრაზა, ჯერ ყველაზე ზუსტი, მერე უფრო ზოგადი.`,
};

const CHANNEL_LINE = /^\s*\[([^\]\n]+)\]\s*(.*)$/;
const plainName = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
/** The channels that a prompt has lines of their own for, such as "[DG Creator] colors: ...". */
export const promptChannels = (prompt: string) => [...new Set(prompt.split("\n").flatMap((l) => CHANNEL_LINE.exec(l)?.[1] ?? []))];
/** Leaves the common lines and those of one channel. */
export function promptFor(prompt: string, channel: string): string {
  const title = plainName(channel);
  return prompt.split("\n").flatMap((l) => {
    const m = CHANNEL_LINE.exec(l);
    return !m ? [l] : title.includes(plainName(m[1])) ? [m[2]] : []; // the channel's YouTube title may be longer
  }).join("\n");
}

/** `base` is the image without a caption; `title` is the title it was drawn for. */
export type Thumb = { url: string; base: string; title: string };

export type Card = {
  id: string;
  createdAt: string;
  updatedAt: string;
  topic: string;
  script: string;
  titles: string[];
  /** Index of the title and thumbnail that go to YouTube. */
  chosen: number;
  thumbs: (Thumb | null)[];
  /** Short hook written on each thumbnail; missing on cards made before captions were saved. */
  captions?: string[];
  description: string;
  keywords: string[];
  category: string;
  madeForKids: boolean;
  syntheticMedia: boolean;
  channelId: string | null;
  /** ISO time, or null to leave the video private. */
  publishAt: string | null;
  /** An unfinished upload. */
  upload?: { size: number; startedAt: string };
  videoId?: string;
  publishedAt?: string;
};

export type ChannelInfo = { id: string; title: string; thumbnail: string };
export type StudioData = { ready: boolean; user: ChannelInfo; channels: ChannelInfo[]; prompts: Prompts; cards: Card[] };

export type Status = "draft" | "ready" | "uploading" | "private" | "scheduled" | "published";
export const STATUS: Record<Status, { label: string; cls: string }> = {
  draft: { label: "შესავსებია", cls: "bg-paper text-muted border-line" },
  ready: { label: "მზადაა", cls: "bg-green-100 text-good border-green-200" },
  uploading: { label: "აიტვირთება", cls: "bg-amber-100 text-warn border-amber-200" },
  private: { label: "ატვირთულია, დახურული", cls: "bg-white text-ink border-ink/40" },
  scheduled: { label: "დასქეჯულებულია", cls: "bg-brand-soft text-brand-deep border-brand-tint" },
  published: { label: "გამოქვეყნებულია", cls: "bg-night text-white border-night" },
};

/** What still has to be filled in before the video can be uploaded. */
export function missing(c: Card): string[] {
  const out: string[] = [];
  if (c.titles.filter(Boolean).length < TITLES) out.push(`${TITLES} სათაური`);
  if (c.thumbs.filter(Boolean).length < TITLES) out.push(`${TITLES} თამბნეილი`);
  if (!c.description) out.push("აღწერა");
  if (!c.keywords.length) out.push("keyword-ები");
  if (!c.channelId) out.push("არხი");
  return out;
}

export function statusOf(c: Card): Status {
  if (c.publishedAt) return "published";
  if (c.videoId) return c.publishAt ? "scheduled" : "private";
  if (c.upload) return "uploading";
  return missing(c).length ? "draft" : "ready";
}

export const byteLength = (s: string) => new TextEncoder().encode(s).length;
/** YouTube counts commas between tags, and quotes around tags with spaces. */
export const tagChars = (tags: string[]) => tags.reduce((n, t) => n + t.length + (/\s/.test(t) ? 2 : 0), Math.max(0, tags.length - 1));

const NO_BRACKETS = "YouTube არ უშვებს < და > სიმბოლოებს.";
const plain = (s: string) => !/[<>]/.test(s);

/** Fields a person or Claude may change. Anything left out stays as it is. */
export const patchSchema = z.object({
  topic: z.string().trim().min(1).max(MAX.topic).optional().describe("Short working name of the video"),
  script: z.string().trim().max(MAX.script).optional().describe("2-3 sentences: what happens in the video and its main moment. The thumbnails are drawn from it"),
  titles: z.array(z.string().trim().max(MAX.title, `სათაური მაქსიმუმ ${MAX.title} სიმბოლოა.`).refine(plain, NO_BRACKETS)).max(TITLES).optional()
    .describe(`Exactly ${TITLES} alternative titles, written with the saved title prompt. Replaces the whole list`),
  captions: z.array(z.string().trim().max(MAX.caption, `წარწერა მაქსიმუმ ${MAX.caption} სიმბოლოა.`)).max(TITLES).optional()
    .describe("The hook text the site writes on each thumbnail, in the order of the titles, by the rules of the saved thumbnail prompt: at most 4-5 words that do not repeat the title. An empty string means no text. Replaces the whole list and costs nothing"),
  description: z.string().trim().refine(plain, NO_BRACKETS)
    .refine((s) => byteLength(s) <= MAX.descriptionBytes, `აღწერა ძალიან გრძელია: YouTube-ის ზღვარია ${MAX.descriptionBytes} ბაიტი, ქართულად დაახლოებით 1600 ასო.`).optional()
    .describe("SEO description, written with the saved description prompt. YouTube allows 5000 bytes, which is only about 1600 Georgian letters"),
  keywords: z.array(z.string().trim().min(1).max(100).refine((s) => plain(s) && !s.includes(","), "keyword-ში მძიმე და < > არ შეიძლება."))
    .refine((t) => tagChars(t) <= MAX.tagChars, `keyword-ები ჯამში ${MAX.tagChars} სიმბოლოს არ უნდა აღემატებოდეს.`).optional()
    .describe("YouTube tags, 500 characters in total. Replaces the whole list"),
  category: z.enum(CATEGORIES.flatMap(([id]) => (id ? [id] : [])) as [string, ...string[]]).optional()
    .describe(`YouTube category id: ${CATEGORIES.filter(([id]) => id).map(([id, l]) => `${id} = ${l}`).join(", ")}`),
  madeForKids: z.boolean().optional().describe("The user's legal declaration to YouTube. Set to true only if they say the video is made for kids"),
  syntheticMedia: z.boolean().optional().describe("True if the video shows realistic altered or AI-made content, which YouTube requires to be disclosed"),
  channelId: z.string().max(60).nullable().optional().describe("Channel the video goes to; one of the connected channels"),
  publishAt: z.iso.datetime({ offset: true }).nullable().optional()
    .describe("When YouTube makes the video public: ISO 8601 with a UTC offset. null leaves it private. Read times the user gives without a zone as Tbilisi time (+04:00)"),
});
export type Patch = z.infer<typeof patchSchema>;
