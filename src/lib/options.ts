// Countries and categories offered by the site and by the MCP tools.
export const REGIONS = [
  { code: "US", label: "აშშ", lang: "en" },
  { code: "GB", label: "დიდი ბრიტანეთი", lang: "en" },
  { code: "DE", label: "გერმანია", lang: "de" },
  { code: "UA", label: "უკრაინა", lang: "uk" },
  { code: "TR", label: "თურქეთი", lang: "tr" },
  { code: "RU", label: "რუსეთი", lang: "ru" },
  { code: "GE", label: "საქართველო", lang: "ka" },
];

/** Search regions plus "all countries" (no regionCode sent to YouTube, English suggestions). */
export const REGIONS_GLOBAL = [{ code: "ALL", label: "მთელი მსოფლიო", lang: "en" }, ...REGIONS];

/** Selected at first: worldwide where the search allows it, otherwise (YouTube's trending list) the first country. */
export const DEFAULT_REGION = "ALL";
export const DEFAULT_COUNTRY = "US";

/** YouTube video categories for the trending list; "" means all of them. */
export const CATEGORIES = [["", "ყველა"], ["10", "მუსიკა"], ["20", "გეიმინგი"], ["24", "გართობა"], ["22", "ხალხი და ბლოგები"], ["27", "განათლება"], ["28", "მეცნიერება და ტექ."], ["17", "სპორტი"], ["25", "ახალი ამბები"], ["26", "როგორ და სტილი"]];

/** Publish-date windows for the searches. `days: null` means no limit. */
export const PERIODS = [
  { id: "30d", label: "ბოლო 30 დღე", days: 30 },
  { id: "90d", label: "ბოლო 3 თვე", days: 90 },
  { id: "180d", label: "ბოლო 6 თვე", days: 180 },
  { id: "1y", label: "ბოლო 1 წელი", days: 365 },
  { id: "2y", label: "ბოლო 2 წელი", days: 730 },
  { id: "all", label: "ნებისმიერი დრო", days: null },
] as const;
export type PeriodId = (typeof PERIODS)[number]["id"];
export const DEFAULT_PERIOD: PeriodId = "1y";

/** Unknown or missing values fall back to the default, so old links open with the 1-year window. */
export const toPeriod = (raw?: string | null): PeriodId => PERIODS.find((p) => p.id === raw)?.id ?? DEFAULT_PERIOD;
export const periodLabel = (id: PeriodId) => PERIODS.find((p) => p.id === id)!.label;

/** Start of the window as an ISO time, or undefined for no limit. Cut to the UTC day, so repeated searches hit the cache. */
export function periodStart(id: PeriodId, now = Date.now()): string | undefined {
  const days = PERIODS.find((p) => p.id === id)!.days;
  if (days === null) return undefined;
  return new Date(Math.floor(now / 86400000 - days) * 86400000).toISOString().replace(".000Z", "Z");
}
