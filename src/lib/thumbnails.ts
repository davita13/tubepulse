// Thumbnail generation through Cloudflare Workers AI (free plan: 10,000 neurons a day).
// CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN live only on the server and never reach the browser.
import "server-only";
import { getSession } from "./session";
import { YtError } from "./youtube";
import { VARIANTS } from "./thumbnail-config";

const IMAGE_MODEL = "@cf/black-forest-labs/flux-2-klein-4b";
const TEXT_MODEL = "@cf/zai-org/glm-4.7-flash";
export const WIDTH = 1280;
export const HEIGHT = 720;

/** Only signed-in people may spend the daily quota. THUMBNAIL_CHANNEL_IDS narrows it to specific channels. */
export function requireUser(req: Request) {
  const s = getSession(req);
  if (!s) throw new YtError("თამბნეილის შესაქმნელად შედით Google-ით.", 401);
  const allowed = (process.env.THUMBNAIL_CHANNEL_IDS ?? "").split(",").map((x) => x.trim()).filter(Boolean);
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

export function parseIdeas(text: string): string[] | null {
  const from = text.indexOf("["), to = text.lastIndexOf("]");
  if (from < 0 || to <= from) return null;
  try {
    const list: unknown = JSON.parse(text.slice(from, to + 1));
    if (!Array.isArray(list)) return null;
    const ideas = list.filter((x): x is string => typeof x === "string" && x.trim().length > 0).slice(0, VARIANTS);
    return ideas.length === VARIANTS ? ideas : null;
  } catch {
    return null;
  }
}

/** Turns the form into image prompts. If the text model answers badly, falls back to the filled template plus fixed angles. */
export async function thumbnailIdeas(title: string, script: string, template: string): Promise<string[]> {
  const brief = fillTemplate(template, title, script);
  const r = await run<{ response?: string; choices?: { message?: { content?: string | null } }[] }>(TEXT_MODEL, {
    messages: [
      { role: "system", content: SYSTEM },
      { role: "user", content: `Title: ${title}\n\nScript summary: ${script || "-"}\n\nCreator's instructions:\n${brief}` },
    ],
    max_completion_tokens: 1500,
    chat_template_kwargs: { enable_thinking: false },
  });
  const ideas = parseIdeas(r.choices?.[0]?.message?.content ?? r.response ?? "");
  return ideas ?? ANGLES.map((a) => `YouTube thumbnail photo about "${title}". ${a} ${brief}`);
}

export async function thumbnailImage(prompt: string): Promise<Buffer<ArrayBuffer>> {
  const form = new FormData();
  form.set("prompt", `${prompt}\nNo text, no letters, no watermark.`);
  form.set("width", String(WIDTH));
  form.set("height", String(HEIGHT));
  const { image } = await run<{ image?: string }>(IMAGE_MODEL, form);
  if (!image) throw new YtError("სურათი ვერ შეიქმნა. სცადეთ თავიდან.", 502);
  return Buffer.from(image, "base64");
}

export function imageType(b: Uint8Array) {
  if (b[0] === 0x89 && b[1] === 0x50) return "image/png";
  if (b[0] === 0x52 && b[1] === 0x49) return "image/webp";
  return "image/jpeg";
}
