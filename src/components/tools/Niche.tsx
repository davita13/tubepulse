"use client";
import { useState } from "react";
import Link from "next/link";
import type { KeywordReport, NicheAuto } from "@/lib/analysis";
import { OUTLIER_MEGA_X, OUTLIER_X } from "@/lib/rate";
import { Badge, ErrorBox, Loading, PageHead, REGIONS_GLOBAL, RegionSelect, Section, scoreColor, useApi, useOnLoad, syncUrl } from "../ui";
import { fmt } from "../format";
import Icon from "../Icon";

type Resp = {
  topics: (KeywordReport & { topic: string })[];
  channels: { id: string; title: string; subscribers: number; thumbnail: string; median: number; best: { id: string; title: string; views: number; ratio: number } | null }[];
  top3Share: number;
  auto: NicheAuto;
};

type Item = { n: number; key: string; title: string; how: string; auto?: keyof NicheAuto["notes"] };
const ITEMS: Item[] = [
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

export default function Niche() {
  const [topics, setTopics] = useState("");
  const [region, setRegion] = useState("GE");
  const [manual, setManual] = useState<Record<string, number>>({});
  const { data, error, loading, run } = useApi<Resp>();
  const go = (t = topics, reg = region) => {
    const list = t.split(/[,\n]/).map((s) => s.trim()).filter(Boolean).slice(0, 5).join(",");
    if (!list) return;
    syncUrl({ topics: list, region: reg });
    const lang = REGIONS_GLOBAL.find((r) => r.code === reg)?.lang ?? "ka";
    run(`/api/niche?topics=${encodeURIComponent(list)}&region=${reg}&lang=${lang}`);
  };
  useOnLoad((p) => {
    const reg = p.get("region") || "GE"; setRegion(reg);
    const t = p.get("topics"); if (t) { const v = t.split(",").join("\n"); setTopics(v); go(v, reg); }
  });

  const score = (it: Item) => (it.auto && data ? data.auto[it.auto] : manual[it.key]);
  const total = ITEMS.reduce((s, it) => s + (score(it) ?? 0), 0);
  const answered = ITEMS.filter((it) => score(it) !== undefined).length;
  const verdict = total >= 14 ? { t: "ძლიერი ნიშა", d: "წინ წადი: დაიწყე პროდუქცია, აშენე არხი.", c: "#15803d" }
    : total >= 10 ? { t: "რისკიანი", d: "გადასინჯე პუნქტები, სადაც 0 ან 1 გაქვს.", c: "#f15b12" }
    : { t: "გადააფასე", d: "შეცვალე ნიშა ან მოძებნე ახალი კუთხე (ლურჯი ოკეანე).", c: "#b91c1c" };

  return (
    <>
      <PageHead kicker="ნიშის შეფასება" title="ნიშის ვალიდატორი">
        შეამოწმე ნიშა ციფრებით, არა ინტუიციით. ჩაწერე ნიშის 1–5 მთავარი თემა (თითო ხაზზე). 4 პუნქტს YouTube-ის მონაცემებით ავტომატურად შევაფასებთ, დანარჩენ 6-ს შენ შეაფასებ.
        <form onSubmit={(e) => { e.preventDefault(); go(); }} className="mt-6 grid sm:grid-cols-[1fr_auto] gap-3 max-w-3xl">
          <textarea className="input min-h-[120px]" value={topics} onChange={(e) => setTopics(e.target.value)} placeholder={"youtube არხის გახსნა\nვიდეოს მონტაჟი ტელეფონით\nyoutube მონეტიზაცია"} aria-label="თემები" />
          <div className="grid gap-3 content-start">
            <RegionSelect global value={region} onChange={setRegion} />
            <button className="btn-primary" disabled={loading}>{loading ? "მოწმდება…" : "შემოწმება"}<Icon name="arrow" className="w-4 h-4" /></button>
          </div>
        </form>
        <p className="text-sm mt-2">ერთი შემოწმება ~ 500–800 ერთეულს ხარჯავს დღიური 10 000-იანი API ლიმიტიდან.</p>
      </PageHead>
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        {error && <ErrorBox message={error} />}
        {loading && <Loading />}
        <div className="mt-8 grid lg:grid-cols-[1fr_340px] gap-6 items-start">
          <div className="grid gap-6">
            {data && !loading && (
              <>
                <Section title="თემების ქულები">
                  <div className="grid gap-3">
                    {data.topics.map((t) => (
                      <div key={t.topic} className="grid grid-cols-[1fr_auto] sm:grid-cols-[1fr_repeat(3,90px)] gap-3 items-center rounded-xl border border-line p-3">
                        <Link href={`/keywords?q=${encodeURIComponent(t.topic)}`} className="font-semibold hover:text-brand-deep">{t.topic}</Link>
                        <span className="text-right"><span className="block text-2xl font-bold tabular" style={{ color: scoreColor(t.overall) }}>{t.overall}</span><Badge rating={t.overall >= 60 ? { tone: "good", label: "ძლიერი", rule: "ქულა ≥ 60" } : t.overall >= 30 ? { tone: "good", label: "მწვანე შუქი", rule: "ქულა 30+ = მწვანე შუქი" } : { tone: "bad", label: "ფრთხილად", rule: "ქულა < 30" }} /></span>
                        <span className="hidden sm:block text-sm text-muted">მოთხ. {t.demand}</span>
                        <span className="hidden sm:block text-sm text-muted">კონკ. {t.competition}</span>
                      </div>
                    ))}
                  </div>
                </Section>
                <Section title="ნიშის მთავარი არხები და მათი outlier-ები">
                  <ul className="divide-y divide-line/60">
                    {data.channels.map((c) => (
                      <li key={c.id} className="py-3 flex gap-3 items-center">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={c.thumbnail} alt="" className="w-10 h-10 rounded-full" />
                        <div className="min-w-0 flex-1">
                          <Link href={`/channel?q=${c.id}`} className="font-semibold hover:text-brand-deep">{c.title}</Link>
                          <p className="text-sm text-muted truncate">{fmt(c.subscribers)} გამომწერი · მედიანა {fmt(c.median)}{c.best && <> · საუკეთესო: <a className="hover:text-brand-deep" href={`https://www.youtube.com/watch?v=${c.best.id}`} target="_blank" rel="noreferrer">{c.best.title}</a></>}</p>
                        </div>
                        {c.best && <span className={`rounded-full px-3 py-1 text-sm font-bold tabular ${c.best.ratio >= OUTLIER_MEGA_X ? "bg-green-700 text-white" : c.best.ratio >= OUTLIER_X ? "bg-green-600 text-white" : "bg-paper text-muted border border-line"}`} title={`საუკეთესო ვიდეო / არხის მედიანა: ≥ ${OUTLIER_X}x = outlier`}>{c.best.ratio >= OUTLIER_X && "✓ "}{c.best.ratio}x</span>}
                      </li>
                    ))}
                  </ul>
                </Section>
              </>
            )}
            <Section title="10-პუნქტიანი შეფასება">
              <ol className="grid gap-3">
                {ITEMS.map((it) => {
                  const s = score(it);
                  return (
                    <li key={it.key} className="rounded-xl border border-line p-4 grid sm:grid-cols-[1fr_auto] gap-3 items-center">
                      <div>
                        <p className="font-semibold">{String(it.n).padStart(2, "0")} · {it.title} {it.auto && <span className="ml-1 text-xs font-medium text-brand-deep bg-brand-soft rounded-full px-2 py-0.5">ავტომატური</span>}</p>
                        <p className="text-[15px] text-muted">{it.auto && data ? data.auto.notes[it.auto] : it.how}</p>
                      </div>
                      <div className="flex gap-1.5" role="radiogroup" aria-label={it.title}>
                        {[0, 1, 2].map((v) => (
                          <button key={v} type="button" role="radio" aria-checked={s === v} disabled={!!it.auto}
                            onClick={() => setManual({ ...manual, [it.key]: v })}
                            className={`w-11 h-11 rounded-xl font-bold border transition-colors ${s === v ? (v === 2 ? "bg-good text-white border-good" : v === 1 ? "bg-brand text-white border-brand" : "bg-bad text-white border-bad") : "border-line hover:border-brand"} disabled:cursor-default ${it.auto && s !== v ? "opacity-40" : ""}`}>{v}</button>
                        ))}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </Section>
          </div>
          <aside className="lg:sticky lg:top-24 card p-6 text-center">
            <p className="text-muted">ჯამური ქულა</p>
            <p className="text-6xl font-bold tabular mt-2" style={{ color: answered ? verdict.c : "#5f6067" }}>{total}<span className="text-2xl text-muted">/20</span></p>
            <p className="text-sm text-muted mt-1">შეფასებულია {answered}/10 პუნქტი</p>
            {answered === 10 ? (
              <div className="mt-4 rounded-xl p-4" style={{ background: verdict.c + "14" }}>
                <p className="font-caps text-xl" style={{ color: verdict.c }}>{verdict.t}</p>
                <p className="text-[15px] mt-1">{verdict.d}</p>
              </div>
            ) : <p className="mt-4 text-[15px] text-muted">შეაფასე ყველა პუნქტი საბოლოო დასკვნისთვის.</p>}
            <div className="mt-5 text-left text-sm grid gap-1 text-muted">
              <p><b className="text-good">14–20</b> ძლიერი ნიშა</p>
              <p><b className="text-brand-deep">10–13</b> რისკიანი, გადასინჯე</p>
              <p><b className="text-bad">&lt; 10</b> გადააფასე</p>
            </div>
          </aside>
        </div>
      </div>
    </>
  );
}
