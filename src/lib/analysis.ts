// Pure scoring logic.
import { OUTLIER_X } from "./rate";
import type { Channel, Video } from "./youtube";

export const DAY = 86400000;

export function median(nums: number[]): number {
  const a = nums.filter((n) => Number.isFinite(n)).sort((x, y) => x - y);
  if (!a.length) return 0;
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}

export function ageDays(iso: string, now = Date.now()): number {
  return Math.max(1, (now - new Date(iso).getTime()) / DAY);
}

export function viewsPerDay(v: Pick<Video, "views" | "publishedAt">, now = Date.now()) {
  return v.views / ageDays(v.publishedAt, now);
}

export function engagementRate(v: Pick<Video, "views" | "likes" | "comments">) {
  return v.views ? ((v.likes + v.comments) / v.views) * 100 : 0;
}

const clamp = (n: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, n));
/** Maps a value on a log scale between lo and hi to 0..100. */
const logScore = (x: number, lo: number, hi: number) =>
  clamp(((Math.log10(Math.max(x, 1)) - Math.log10(lo)) / (Math.log10(hi) - Math.log10(lo))) * 100);

// ---------- Keyword score ----------
export type KeywordReport = {
  keyword: string;
  demand: number; // 0..100
  competition: number; // 0..100 (higher = harder)
  overall: number; // 0..100 (30+ is a green light)
  medianViews: number;
  medianViewsPerDay: number;
  medianSubs: number;
  smallChannelWins: number; // results from channels < 100K subs with above-median views
  titleMatchShare: number; // % of top results with the exact phrase in title
  freshShare: number; // % of top results younger than 1 year
  totalResults: number;
  suggestionCount: number;
};

export function scoreKeyword(
  keyword: string,
  videos: Video[],
  channels: Map<string, Channel>,
  totalResults: number,
  suggestionCount: number,
): KeywordReport {
  const now = Date.now();
  const top = videos.slice(0, 20);
  const vpd = top.map((v) => viewsPerDay(v, now));
  const views = top.map((v) => v.views);
  const subs = top.map((v) => channels.get(v.channelId)?.subscribers ?? 0);
  const kw = keyword.toLowerCase().trim();
  const titleMatch = top.filter((v) => v.title.toLowerCase().includes(kw)).length;
  const fresh = top.filter((v) => ageDays(v.publishedAt, now) < 365).length;
  const medViews = median(views);
  const smallWins = top.filter((v) => (channels.get(v.channelId)?.subscribers ?? 0) < 100_000 && v.views >= medViews).length;

  // Demand: how many views the ranking videos pull per day + how rich autocomplete is.
  const demand = clamp(logScore(median(vpd), 5, 50_000) * 0.75 + clamp(suggestionCount * 10) * 0.25);
  // Competition: size of channels holding the top spots, how optimised titles are, result count.
  const competition = clamp(
    logScore(median(subs), 1_000, 5_000_000) * 0.55 +
      (top.length ? (titleMatch / top.length) * 100 : 0) * 0.25 +
      logScore(totalResults, 1_000, 1_000_000) * 0.2 -
      (top.length ? (smallWins / top.length) * 100 : 0) * 0.2,
  );
  const overall = Math.round(clamp(demand * 0.6 + (100 - competition) * 0.4));
  return {
    keyword,
    demand: Math.round(demand),
    competition: Math.round(competition),
    overall,
    medianViews: Math.round(medViews),
    medianViewsPerDay: Math.round(median(vpd)),
    medianSubs: Math.round(median(subs)),
    smallChannelWins: smallWins,
    titleMatchShare: top.length ? Math.round((titleMatch / top.length) * 100) : 0,
    freshShare: top.length ? Math.round((fresh / top.length) * 100) : 0,
    totalResults,
    suggestionCount,
  };
}

export function keywordVerdict(overall: number) {
  if (overall >= 60) return { t: "ძლიერი თემა", d: "მოთხოვნა მაღალია, კონკურენცია მართვადი. იმუშავე ამ თემაზე." };
  if (overall >= 30) return { t: "მწვანე შუქი", d: "ქულა 30+. თემა ღირს, იპოვე საკუთარი კუთხე." };
  return { t: "სუსტი თემა", d: "ან ძალიან ცოტა ეძებს, ან ბაზარს დიდი არხები ფლობენ. სცადე უფრო ვიწრო ფრაზა." };
}

// ---------- Outliers ----------
export function withOutlierScore<T extends Pick<Video, "views">>(videos: T[]) {
  const med = median(videos.map((v) => v.views)) || 1;
  return videos.map((v) => ({ ...v, outlier: v.views / med }));
}

// ---------- Video audit ----------
export type Check = { id: string; label: string; ok: boolean | "warn"; detail: string; lesson: string };

const GREETING = /^(გამარჯობა|სალამი|მოგესალმებით|hello|hi |hey|welcome|კეთილი იყოს)/i;

export function auditVideo(v: Video, focusKeyword?: string): { score: number; checks: Check[] } {
  const checks: Check[] = [];
  const title = v.title.trim();
  const desc = v.description ?? "";
  const kw = (focusKeyword || guessKeyword(v)).toLowerCase();
  const first125 = desc.slice(0, 125);

  checks.push({
    id: "title-len",
    label: "სათაურის სიგრძე ≤ 60 სიმბოლო",
    ok: title.length <= 60 ? true : title.length <= 70 ? "warn" : false,
    detail: `${title.length} სიმბოლო. გრძელი სათაური მობილურზე იჭრება, მთავარი აზრი დასაწყისში დასვი.`,
    lesson: "",
  });
  if (kw) {
    const pos = title.toLowerCase().indexOf(kw);
    checks.push({
      id: "title-kw",
      label: "საძიებო ფრაზა სათაურის დასაწყისში",
      ok: pos === -1 ? false : pos <= 20 ? true : "warn",
      detail: pos === -1 ? `„${kw}“ სათაურში არ არის.` : `„${kw}“ იწყება ${pos + 1}-ე სიმბოლოდან.`,
      lesson: "",
    });
  }
  checks.push({
    id: "desc-first",
    label: "აღწერის პირველი 125 სიმბოლო: ღირებულება + keyword",
    ok: !first125.trim() || GREETING.test(first125.trim()) ? false : kw && !first125.toLowerCase().includes(kw) ? "warn" : true,
    detail: !first125.trim()
      ? "აღწერა ცარიელია."
      : GREETING.test(first125.trim())
        ? "აღწერა მისალმებით იწყება: ეს ხაზი ძიებაში ჩანს, დაწერე კონკრეტული ღირებულება."
        : kw && !first125.toLowerCase().includes(kw)
          ? "მთავარი საძიებო ფრაზა პირველ 125 სიმბოლოში არ ჩანს."
          : "კარგი: ზედა ხაზი კონკრეტულია.",
    lesson: "",
  });
  const words = desc.split(/\s+/).filter(Boolean).length;
  checks.push({
    id: "desc-len",
    label: "აღწერის მოცულობა (~200–500 სიტყვა)",
    ok: words >= 200 ? true : words >= 80 ? "warn" : false,
    detail: `${words} სიტყვა.`,
    lesson: "",
  });
  const stamps = [...desc.matchAll(/(?:^|\n)\s*(\d{1,2}:)?\d{1,2}:\d{2}/g)].length;
  const startsZero = /(?:^|\n)\s*0?0:00/.test(desc);
  checks.push({
    id: "chapters",
    label: "თავები (chapters): 0:00-დან, მინიმუმ 3",
    ok: stamps >= 3 && startsZero ? true : stamps > 0 ? "warn" : v.duration < 180 ? "warn" : false,
    detail: stamps ? `${stamps} დროის ნიშნული${startsZero ? "" : ", მაგრამ 0:00 არ არის"}.` : "თაიმკოდები არ არის.",
    lesson: "",
  });
  const hashtags = (desc.match(/#[\p{L}\p{N}_]+/gu) ?? []).length;
  checks.push({
    id: "hashtags",
    label: "3–5 რელევანტური ჰეშთეგი",
    ok: hashtags >= 3 && hashtags <= 5 ? true : hashtags > 15 ? false : "warn",
    detail: `${hashtags} ჰეშთეგი.${hashtags > 15 ? " 15-ზე მეტის შემთხვევაში YouTube ყველას აიგნორებს." : ""}`,
    lesson: "",
  });
  const tagChars = v.tags.join(",").length;
  checks.push({
    id: "tags",
    label: "ტეგები (ძირითადი keywords)",
    ok: v.tags.length >= 5 ? true : v.tags.length > 0 ? "warn" : false,
    detail: `${v.tags.length} ტეგი, ${tagChars}/500 სიმბოლო.`,
    lesson: "",
  });
  checks.push({
    id: "captions",
    label: "სუბტიტრები ატვირთულია",
    ok: v.caption ? true : "warn",
    detail: v.caption ? "ხელით ატვირთული სუბტიტრები არის." : "მხოლოდ ავტომატური (ან არცერთი). გადაამოწმე ან ატვირთე.",
    lesson: "",
  });
  checks.push({
    id: "hd",
    label: "HD ხარისხი",
    ok: v.definition === "hd",
    detail: v.definition === "hd" ? "HD (720p+)." : "SD ხარისხი.",
    lesson: "",
  });
  if (v.madeForKids !== undefined)
    checks.push({
      id: "kids",
      label: "აუდიტორია: „არა ბავშვებისთვის“",
      ok: v.madeForKids ? "warn" : true,
      detail: v.madeForKids
        ? "ვიდეო მონიშნულია „ბავშვებისთვის“: ითიშება კომენტარები, end screen, cards, ზარი. დარწმუნდი, რომ ეს სწორია."
        : "სწორად არის მონიშნული.",
      lesson: "",
    });
  const links = (desc.match(/https?:\/\//g) ?? []).length;
  checks.push({
    id: "links",
    label: "ბმულები / შემდეგი ვიდეო აღწერაში",
    ok: links > 0 ? true : "warn",
    detail: links ? `${links} ბმული.` : "ბმული არ არის: დაამატე დაკავშირებული ვიდეო ან პლეილისტი.",
    lesson: "",
  });

  const pts = checks.reduce((s, c) => s + (c.ok === true ? 1 : c.ok === "warn" ? 0.5 : 0), 0);
  return { score: Math.round((pts / checks.length) * 100), checks };
}

/** Rough focus keyword: the first 2–4 words of the title before a separator. */
export function guessKeyword(v: Pick<Video, "title" | "tags">): string {
  if (v.tags[0]) return v.tags[0];
  const head = v.title.split(/[|:\-–—(!?]/)[0].trim();
  return head.split(/\s+/).slice(0, 3).join(" ");
}

// ---------- Title lab ----------
export type TitleIdea = { formula: string; template: string; text: string; note: string };

export const CURIOSITY_TEMPLATES: { type: string; t: (k: string) => string }[] = [
  { type: "ისტორია", t: (k) => `რა მოხდა, როცა ${k} ვცადე` },
  { type: "საპირისპირო მოლოდინი", t: (k) => `რატომ არ მუშაობს ${k} (და რა მუშაობს)` },
  { type: "ფარული ცოდნა", t: (k) => `${k}: სიმართლე, რომელსაც არავინ გეუბნება` },
  { type: "გამოცდილება", t: (k) => `ვცადე ${k}: აი, რა აღმოვაჩინე` },
  { type: "ერთი რამ", t: (k) => `ერთი რამ, რამაც ჩემი ${k} შეცვალა` },
  { type: "გაფრთხილება", t: (k) => `ნუ დაიწყებ ${k}-ს, სანამ ამას არ ნახავ` },
  { type: "აღმოჩენა", t: (k) => `${k}: აღმოვაჩინე ერთი რამ, რაც არსად მინახავს` },
];

export function titleIdeas(keyword: string, number = 5): TitleIdea[] {
  const k = keyword.trim();
  const ideas: TitleIdea[] = CURIOSITY_TEMPLATES.map((c) => ({
    formula: "ცნობისმოყვარეობის ბზარი",
    template: c.type,
    text: c.t(k),
    note: "პასუხი ვიდეოში ნამდვილად უნდა იყოს.",
  }));
  ideas.push(
    { formula: "რიცხვი / კონკრეტიკა", template: "რიცხვი + თემა + შედეგი", text: `${k}: ${number} შეცდომა, რომელსაც დამწყები უშვებს`, note: "რიცხვი ნამდვილი უნდა იყოს: რამდენიც ვიდეოშია." },
    { formula: "რიცხვი / კონკრეტიკა", template: "გაზომილი შედეგი", text: `${k}: [რამდენი]-დან [რამდენამდე] [რა დროში]`, note: "ფრჩხილებში ჩაწერე შენი რეალური ციფრები." },
    { formula: "რიცხვი / კონკრეტიკა", template: "როგორ + დრო", text: `როგორ ${k} [დროში] — ნაბიჯ-ნაბიჯ`, note: "ვიდეოში ნაბიჯები, რომლებსაც მაყურებელი გაიმეორებს." },
    { formula: "კონტრასტი", template: "მეგონა / აღმოჩნდა", text: `${k}: მეგონა [X], აღმოჩნდა [Y]`, note: "პასუხი წინასწარ არ უნდა ჩანდეს." },
    { formula: "კონტრასტი", template: "ყველა ფიქრობს", text: `ყველა ფიქრობს, რომ ${k} [X]. სინამდვილეში [Y]`, note: "კონტრასტი მუშაობს, როცა შედეგი სადავოა." },
    { formula: "კონტრასტი", template: "X თუ Y", text: `${k}: [X] თუ [Y] — რომელი მუშაობს?`, note: "ორივე მხარე დამაჯერებელი უნდა იყოს." },
  );
  return ideas;
}

export type TitleCheck = { label: string; ok: boolean | "warn"; detail: string };
export function checkTitle(title: string, keyword?: string): TitleCheck[] {
  const t = title.trim();
  const out: TitleCheck[] = [];
  out.push({ label: "სიგრძე ≤ 60", ok: t.length <= 60 ? true : t.length <= 70 ? "warn" : false, detail: `${t.length} სიმბოლო` });
  if (keyword) {
    const pos = t.toLowerCase().indexOf(keyword.toLowerCase());
    out.push({ label: "საძიებო ფრაზა დასაწყისში", ok: pos === -1 ? false : pos <= 20 ? true : "warn", detail: pos === -1 ? "არ შეიცავს" : `პოზიცია ${pos + 1}` });
  }
  const nums = (t.match(/\d+/g) ?? []).length;
  out.push({ label: "ერთი იარაღი (არ არის გადატვირთული)", ok: nums <= 2 ? true : "warn", detail: `${nums} რიცხვი` });
  const vague = /(მნიშვნელოვანი რჩევ|საინტერესო ინფორმაცი|ყველაფერი|important tip|must watch)/i.test(t);
  out.push({ label: "კონკრეტულია (არა ბუნდოვანი)", ok: !vague, detail: vague ? "ბუნდოვანი სიტყვები: შეცვალე გაზომილით" : "კარგი" });
  const caps = t.replace(/[^A-Z]/g, "").length > t.length * 0.5 && t.length > 10;
  out.push({ label: "არ არის მთლიანად CAPS-ით", ok: !caps, detail: caps ? "ძალიან ბევრი დიდი ასო" : "კარგი" });
  return out;
}

// ---------- Niche validator ----------
export type NicheAuto = {
  market: 0 | 1 | 2; // point 3
  demand: 0 | 1 | 2; // point 4
  landscape: 0 | 1 | 2; // point 5
  outliers: 0 | 1 | 2; // point 6
  notes: Record<"market" | "demand" | "landscape" | "outliers", string>;
};

export function nicheAuto(
  keywordScores: number[],
  channelSubs: number[],
  channelOutlierShare: number,
  topViewShare: number,
  topVideoViews: number[],
): NicheAuto {
  const sorted = [...channelSubs].sort((a, b) => b - a);
  const top10 = sorted.slice(0, 10);
  const maxSubs = top10[0] ?? 0;
  const healthyRange = top10.filter((s) => s >= 50_000 && s <= 1_000_000).length;
  const market: 0 | 1 | 2 = maxSubs < 10_000 ? 0 : healthyRange >= 3 ? 2 : 1;

  const greens = keywordScores.filter((s) => s >= 30).length;
  const has100k = topVideoViews.some((v) => v >= 100_000);
  const demand: 0 | 1 | 2 = greens >= Math.ceil(keywordScores.length * 0.7) && has100k ? 2 : greens >= 1 ? 1 : 0;

  const small = channelSubs.filter((s) => s < 100_000).length;
  const landscape: 0 | 1 | 2 = topViewShare >= 0.9 ? 0 : topViewShare < 0.8 && small >= 2 ? 2 : 1;

  const outliers: 0 | 1 | 2 = channelOutlierShare >= 0.25 ? 2 : channelOutlierShare >= 0.1 ? 1 : 0;

  return {
    market,
    demand,
    landscape,
    outliers,
    notes: {
      market: `ყველაზე დიდი არხი: ${fmt(maxSubs)} გამომწერი; 50K–1M დიაპაზონში: ${healthyRange} არხი ტოპ 10-დან.`,
      demand: `${greens}/${keywordScores.length} თემას აქვს ქულა 30+; ${has100k ? "არის" : "არ არის"} 100K+ ნახვიანი ვიდეო.`,
      landscape: `ტოპ 3 არხი იღებს ნახვების ${Math.round(topViewShare * 100)}%-ს; 100K-მდე არხი: ${small}.`,
      outliers: `შემოწმებული არხების ${Math.round(channelOutlierShare * 100)}%-ს აქვს ${OUTLIER_X}x+ outlier ვიდეო.`,
    },
  };
}

export function fmt(n: number): string {
  if (!Number.isFinite(n)) return "—";
  const a = Math.abs(n);
  if (a >= 1e9) return (n / 1e9).toFixed(a >= 1e10 ? 0 : 1).replace(/\.0$/, "") + "B";
  if (a >= 1e6) return (n / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace(/\.0$/, "") + "M";
  if (a >= 1e3) return (n / 1e3).toFixed(a >= 1e4 ? 0 : 1).replace(/\.0$/, "") + "K";
  return String(Math.round(n));
}
