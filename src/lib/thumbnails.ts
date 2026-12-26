// Thumbnail generation. With OPENAI_API_KEY set, OpenAI draws the images (paid per image);
// otherwise Cloudflare Workers AI does (free plan: 10,000 neurons a day).
// All keys live only on the server and never reach the browser.
import "server-only";
import { getSession } from "./session";
import { YtError } from "./youtube";
import { VARIANTS } from "./thumbnail-config";

const IMAGE_MODEL = "@cf/black-forest-labs/flux-2-klein-4b";
const TEXT_MODEL = "@cf/zai-org/glm-4.7-flash";
const OPENAI_MODEL = "gpt-image-2.6-sunburst";
const openaiKey = () => process.env.OPENAI_API_KEY?.trim();
export const WIDTH = 1280;
export const HEIGHT = 720;

/** The site owner's channels. */
export const ownerChannels = () => (process.env.THUMBNAIL_CHANNEL_IDS ?? "").split(",").map((x) => x.trim()).filter(Boolean);

/**
 * Only signed-in people may generate. THUMBNAIL_CHANNEL_IDS narrows it to specific channels, and is
 * mandatory with OpenAI, because there every image costs the site owner money.
 */
export function requireUser(req: Request) {
  const s = getSession(req);
  if (!s) throw new YtError("თამბნეილის შესაქმნელად შედით Google-ით.", 401);
  const allowed = ownerChannels();
  if (!allowed.length && openaiKey())
    throw new YtError(`ფასიანი გენერაციისთვის Vercel-ში დაამატეთ THUMBNAIL_CHANNEL_IDS. თქვენი არხის ID: ${s.channelId}`, 403);
  if (allowed.length && !allowed.includes(s.channelId)) throw new YtError("ამ არხს თამბნეილების გენერაციის უფლება არ აქვს.", 403);
}

function failure(status: number, code: number | undefined): YtError {
  if (code === 3036) return new YtError("დღევანდელი უფასო ლიმიტი ამოიწურა. ლიმიტი განახლდება 04:00-ზე (თბილისის დროით).", 429);
  if (status === 401 || status === 403) return new YtError("Cloudflare-ის გასაღები არასწორია ან Workers AI-ის უფლება არ აქვს.", 500);
  if (status === 429 || code === 3040) return new YtError("სერვისი ახლა გადატვირთულია. სცადეთ ერთ წუთში.", 429);
  return new YtError(`სურათების სერვისის შეცდომა (${code ?? status}).`, 502);
}

async function run<T>(model: string, body: FormData | object): Promise<T> {
  const account = process.env.CLOUDFLARE_ACCOUNT_ID, token = process.env.CLOUDFLARE_API_TOKEN;
  if (!account || !token) throw new YtError("თამბნეილები ჯერ არ არის მორგებული (CLOUDFLARE_ACCOUNT_ID / CLOUDFLARE_API_TOKEN).", 500);
  const form = body instanceof FormData;
  let res: Response;
  try {
    res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/${model}`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, ...(form ? {} : { "content-type": "application/json" }) },
      body: form ? body : JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(90_000),
    });
  } catch {
    throw new YtError("სურათების სერვისმა არ გვიპასუხა. სცადეთ თავიდან.", 504);
  }
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.result) {
    const code = json?.errors?.[0]?.code as number | undefined;
    console.error("workers-ai", model, res.status, code, json?.errors?.[0]?.message);
    throw failure(res.status, code);
  }
  return json.result as T;
}

function openaiFailure(status: number, code: string | undefined): YtError {
  if (code === "moderation_blocked") return new YtError("OpenAI-მ ეს აღწერა უსაფრთხოების წესებით დაბლოკა. შეცვალეთ ტექსტი.", 422);
  if (code === "insufficient_quota" || code === "billing_hard_limit_reached") return new YtError("OpenAI-ის ბალანსი ამოიწურა. შეავსეთ OpenAI-ის API ანგარიში.", 402);
  if (status === 401) return new YtError("OPENAI_API_KEY არასწორია.", 500);
  if (status === 403) return new YtError("OpenAI-ის ანგარიშს სურათების მოდელზე წვდომა არ აქვს. შეიძლება ორგანიზაციის ვერიფიკაცია იყოს საჭირო.", 500);
  if (status === 429) return new YtError("OpenAI-ის წუთიერი ლიმიტი ამოიწურა. სცადეთ ერთ წუთში.", 429);
  return new YtError(`OpenAI-ის შეცდომა (${code ?? status}).`, 502);
}

async function openaiImage(key: string, prompt: string, timeout: number): Promise<string | undefined> {
  let res: Response;
  try {
    res = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ model: OPENAI_MODEL, prompt, size: `${WIDTH}x${HEIGHT}`, quality: "high", output_format: "jpeg", output_compression: 95 }),
      cache: "no-store",
      signal: AbortSignal.timeout(timeout),
    });
  } catch {
    throw new YtError("OpenAI-მ არ გვიპასუხა. სცადეთ თავიდან.", 504);
  }
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    console.error("openai", res.status, json?.error?.code, json?.error?.message);
    throw openaiFailure(res.status, json?.error?.code ?? undefined);
  }
  return json?.data?.[0]?.b64_json;
}

export function fillTemplate(template: string, title: string, script: string) {
  // Replacer functions, so "$&" and similar in the user's text stay literal.
  return template.replace(/\{(title|script)\}/gi, (_, k: string) => (k.toLowerCase() === "title" ? title : script));
}

const SYSTEM = `You are an art director for YouTube thumbnails. You receive a video title, a short script summary and the creator's own style instructions, usually in Georgian.
Write ${VARIANTS} clearly different thumbnail concepts as prompts for an image model. Each must differ in subject, camera distance and mood.
Rules: write in English; 40-80 words each; one strong focal subject that reads at a very small size; high contrast; follow the creator's instructions; no text, letters, numbers, logos or watermarks in the image; keep the left third calm and uncluttered.
Answer with only a JSON array of ${VARIANTS} strings.`;

const ANGLES = [
  "Extreme close-up of the main subject, strong emotion, dramatic side light.",
  "Wide cinematic scene that shows the whole situation, bold color contrast.",
  "Single symbolic object that represents the idea, clean simple background.",
];

export function parseIdeas(text: string, count = VARIANTS): string[] | null {
  const from = text.indexOf("["), to = text.lastIndexOf("]");
  if (from < 0 || to <= from) return null;
  try {
    const list: unknown = JSON.parse(text.slice(from, to + 1));
    if (!Array.isArray(list)) return null;
    const ideas = list.filter((x): x is string => typeof x === "string" && x.trim().length > 0).slice(0, count);
    return ideas.length === count ? ideas : null;
  } catch {
    return null;
  }
}

/** Turns the form into image prompts. If the text model answers badly, falls back to the filled template plus fixed angles. */
export async function thumbnailIdeas(title: string, script: string, template: string): Promise<string[]> {
  const brief = fillTemplate(template, title, script);
  const angled = () => ANGLES.map((a) => `YouTube thumbnail image for a video titled "${title}".\nComposition: ${a} Main subject on the right, calm uncluttered left third, readable at a very small size.\n${brief}`);
  if (openaiKey()) return angled(); // It reads Georgian and plans the scene itself, so no separate text model is needed.
  const answer = await askText(SYSTEM, `Title: ${title}\n\nScript summary: ${script || "-"}\n\nCreator's instructions:\n${brief}`);
  return parseIdeas(answer) ?? angled();
}

async function askText(system: string, user: string): Promise<string> {
  const r = await run<{ response?: string; choices?: { message?: { content?: string | null } }[] }>(TEXT_MODEL, {
    messages: [{ role: "system", content: system }, { role: "user", content: user }],
    max_completion_tokens: 1500,
    chat_template_kwargs: { enable_thinking: false },
  });
  return r.choices?.[0]?.message?.content ?? r.response ?? "";
}

const titlesSystem = (n: number) => `You are an art director for YouTube thumbnails. You receive ${n} alternative titles for one video, a short script summary and the creator's own style instructions, usually in Georgian.
Write one image-model prompt per title, in the same order. Each image must show what its own title promises, so that title and image belong together, and must differ clearly from the others.
Rules: write in English; 40-80 words each; one strong focal subject that reads at a very small size; high contrast; follow the creator's instructions; no text, letters, numbers, logos or watermarks in the image; keep the left third calm and uncluttered.
Answer with only a JSON array of ${n} strings.`;

/** One prompt per title, in the same order. */
export async function titlePrompts(titles: string[], script: string, template: string): Promise<string[]> {
  const direct = () => titles.map((title, i) => {
    const others = titles.filter((_, j) => j !== i);
    return [
      `YouTube thumbnail image for a video titled "${title}".`,
      "Show what this exact title promises: its specific subject, situation and feeling, so that the title and the image clearly belong together.",
      others.length ? `Other thumbnails are made separately for these titles, so do not illustrate them, and choose a clearly different scene and setting, and a different main color unless the instructions below set the colors: ${others.map((t) => `"${t}"`).join(", ")}.` : "",
      `Suggested framing, if it suits the title: ${ANGLES[i % ANGLES.length]}`,
      "Main subject on the right, calm uncluttered left third, readable at a very small size.",
      fillTemplate(template, title, script),
    ].filter(Boolean).join("\n");
  });
  if (openaiKey()) return direct();
  const answer = await askText(titlesSystem(titles.length),
    `Titles:\n${titles.map((t, i) => `${i + 1}. ${t}`).join("\n")}\n\nScript summary: ${script || "-"}\n\nCreator's instructions:\n${fillTemplate(template, titles.join(" / "), script)}`);
  return parseIdeas(answer, titles.length) ?? direct();
}

/** The default timeout leaves room before Vercel stops the function at 300 s. */
export async function thumbnailImage(prompt: string, timeout = 240_000): Promise<Buffer<ArrayBuffer>> {
  const full = `${prompt}\nNo text, no letters, no watermark.`;
  const key = openaiKey();
  const image = key ? await openaiImage(key, full, timeout) : await cloudflareImage(full);
  if (!image) throw new YtError("სურათი ვერ შეიქმნა. სცადეთ თავიდან.", 502);
  return Buffer.from(image, "base64");
}

async function cloudflareImage(prompt: string) {
  const form = new FormData();
  form.set("prompt", prompt);
  form.set("width", String(WIDTH));
  form.set("height", String(HEIGHT));
  return (await run<{ image?: string }>(IMAGE_MODEL, form)).image;
}

export function imageType(b: Uint8Array) {
  if (b[0] === 0x89 && b[1] === 0x50) return "image/png";
  if (b[0] === 0x52 && b[1] === 0x49) return "image/webp";
  return "image/jpeg";
}
