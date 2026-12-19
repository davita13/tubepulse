/** Traffic-light ratings for numbers. Thresholds are rules of thumb (DG lessons + common YouTube benchmarks), not official YouTube rules. */
export type Tone = "good" | "bad" | "warn" | "neutral";
export type Rating = { tone: Tone; label: string; rule: string };
const r = (tone: Tone, label: string, rule: string): Rating => ({ tone, label, rule });

/** A video counts as an outlier at this many times the channel's median views. */
export const OUTLIER_X = 50;
/** ...and as a "mega" outlier at this many. */
export const OUTLIER_MEGA_X = 100;

export const rate = {
  /** (likes+comments)/views in % */
  engagement: (p: number) =>
    p >= 4 ? r("good", "ძლიერი", "≥ 4% ძლიერი ჩართულობაა") : p < 1.5 ? r("bad", "დაბალი", "< 1.5% დაბალი ჩართულობაა") : r("neutral", "საშუალო", "1.5–4% ნორმალურია"),
  /** likes/views in % */
  likes: (p: number) => (p >= 3 ? r("good", "კარგი", "≥ 3% კარგია") : p < 1 ? r("bad", "დაბალი", "< 1% დაბალია") : r("neutral", "საშუალო", "1–3% ნორმალურია")),
  /** comments per 1000 views */
  comments: (p: number) => (p >= 2 ? r("good", "აქტიური", "≥ 2 / 1000 ნახვაზე") : p < 0.5 ? r("bad", "მცირე", "< 0.5 / 1000 ნახვაზე") : r("neutral", "საშუალო", "0.5–2 / 1000 ნახვაზე")),
  /** this video vs channel median (x) */
  vsChannel: (x: number | null) =>
    x != null && x >= OUTLIER_X ? r("good", x >= OUTLIER_MEGA_X ? "სუპერ outlier" : "outlier", `≥ ${OUTLIER_X}x არხის მედიანაზე = outlier`) : r("neutral", "", ""),
  outliers: (n: number) => (n >= 1 ? r("good", "ნიშა ცოცხალია", `მინიმუმ ერთი ${OUTLIER_X}x+ ვიდეო`) : r("neutral", "ჯერ არა", `${OUTLIER_X}x+ outlier ვიდეო არ ჩანს`)),
  cadence: (perWeek: number, daysSince: number | null) =>
    daysSince != null && daysSince > 60 ? r("bad", "გაჩერებულია", "ბოლო ვიდეო 60+ დღის წინ") : perWeek >= 1 ? r("good", "რეგულარული", "≥ 1 ვიდეო კვირაში") : perWeek < 0.25 ? r("bad", "იშვიათი", "< 1 ვიდეო თვეში") : r("neutral", "საშუალო", "1–4 ვიდეო თვეში"),
  /** typical video views as % of subscribers */
  reach: (p: number | null) => (p == null ? r("neutral", "", "") : p >= 30 ? r("good", "აქტიური აუდიტორია", "≥ 30% გამომწერებზე") : p < 5 ? r("bad", "ვერ აღწევს", "< 5% გამომწერებზე") : r("neutral", "საშუალო", "5–30% გამომწერებზე")),
  /** how many of top-20 videos are from small channels that beat the average */
  smallWins: (n: number) => (n >= 3 ? r("good", "შესასვლელი ღიაა", "≥ 3 პატარა არხი ტოპშია") : n === 0 ? r("bad", "დახურულია", "პატარა არხები ტოპში არ ჩანან") : r("neutral", "ცოტაა", "1–2 პატარა არხი ტოპშია")),
  competitors: (subs: number) => (subs < 100_000 ? r("good", "მცირე კონკურენტები", "ტოპ არხების მედიანა < 100K") : subs >= 1_000_000 ? r("bad", "გიგანტები", "ტოპ არხების მედიანა ≥ 1M") : r("neutral", "საშუალო", "100K–1M")),
  /** average view percentage, % */
  avp: (p: number) => (p >= 50 ? r("good", "ძლიერი", "AVP ≥ 50%") : p < 30 ? r("bad", "დაბალი", "AVP < 30%") : r("neutral", "საშუალო", "AVP 30–50%")),
  /** viewers still watching at 30s, fraction */
  hook: (f: number | null) => (f == null ? r("neutral", "", "") : f >= 0.7 ? r("good", "ძლიერი ჰუკი", "≥ 70% რჩება 30 წამზე") : f < 0.5 ? r("bad", "სუსტი ჰუკი", "< 50% რჩება 30 წამზე") : r("neutral", "საშუალო", "50–70% რჩება 30 წამზე")),
  /** CTR vs niche range, fractions */
  ctr: (c: number | null, lo: number, hi: number) => (c == null ? r("neutral", "", "") : c >= hi ? r("good", "ზედა ზღვარზე მაღალი", "ნიშის ზედა ზღვარზე მაღალია") : c < lo ? r("bad", "ქვედა ზღვარზე დაბალი", "ნიშის ქვედა ზღვარზე დაბალია") : r("neutral", "ნორმაში", "ნიშის დიაპაზონშია")),
  net: (n: number) => (n > 0 ? r("good", "იზრდება", "გამომწერები იზრდება") : n < 0 ? r("bad", "მცირდება", "გამომწერები მცირდება") : r("neutral", "უცვლელი", "")),
  /** change vs previous period; ±5% dead zone */
  change: (now: number, before: number) => {
    if (!before) return r("neutral", "", "");
    const c = (now - before) / before;
    return c >= 0.05 ? r("good", "იზრდება", "≥ +5% წინა პერიოდთან") : c <= -0.05 ? r("bad", "ეცემა", "≤ −5% წინა პერიოდთან") : r("neutral", "სტაბილური", "±5% წინა პერიოდთან");
  },
};
