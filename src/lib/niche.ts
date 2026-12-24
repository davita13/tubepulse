// The 10-point niche test: 4 points are scored from YouTube data, 6 by the creator.
import type { NicheAuto } from "./analysis";

export type NicheItem = { n: number; key: string; title: string; how: string; auto?: keyof NicheAuto["notes"] };
export const NICHE_ITEMS: NicheItem[] = [
  { n: 1, key: "ped", title: "PED სამკუთხედი", how: "გატაცება × ექსპერტიზა × მოთხოვნა: სამივე წრე იკვეთება?" },
  { n: 2, key: "ideas", title: "50 იდეის ტესტი", how: "2–3 საათში 50+ კონკრეტულ იდეას წერ? (AI იდეები არ ითვლება)" },
  { n: 3, key: "market", title: "TAM / SAM / SOM", how: "ტოპ 10 არხის ზომა: 50K–1M დიაპაზონი ჯანსაღია.", auto: "market" },
  { n: 4, key: "demand", title: "ძიების მოცულობა", how: "ტოპ თემების 70%+ ქულით 30+ და 100K+ ნახვიანი ვიდეოები.", auto: "demand" },
  { n: 5, key: "landscape", title: "ტოპ 10 არხის აუდიტი", how: "ტოპ 3 არხი ნახვების 80%+-ს ხომ არ იღებს?", auto: "landscape" },
  { n: 6, key: "outliers", title: "Outlier მტკიცებულება ★", how: "ტოპ არხების 25%+-ს აქვს 50x+ outlier ვიდეო.", auto: "outliers" },
  { n: 7, key: "avatar", title: "აუდიტორიის ავატარი + JTBD", how: "5 კონკრეტული წინადადებით აღწერ მაყურებელს?" },
  { n: 8, key: "money", title: "შემოსავლის სამკუთხედი", how: "AdSense, სპონსორები, პროდუქტი: 3-დან 2+ ცხადია?" },
  { n: 9, key: "format", title: "ფორმატი × პიროვნება", how: "შეგიძლია ამ ფორმატის რეალურად წარმოება?" },
  { n: 10, key: "sustain", title: "2-წლიანი მდგრადობა", how: "24 თვე ამ თემაზე კვლავ აღფრთოვანებული იქნები?" },
];

/** Final verdict for the 10-point total (0..20). */
export function nicheVerdict(total: number) {
  if (total >= 14) return { t: "ძლიერი ნიშა", d: "წინ წადი: დაიწყე პროდუქცია, აშენე არხი.", c: "#15803d" };
  if (total >= 10) return { t: "რისკიანი", d: "გადასინჯე პუნქტები, სადაც 0 ან 1 გაქვს.", c: "#f15b12" };
  return { t: "გადააფასე", d: "შეცვალე ნიშა ან მოძებნე ახალი კუთხე (ლურჯი ოკეანე).", c: "#b91c1c" };
}
