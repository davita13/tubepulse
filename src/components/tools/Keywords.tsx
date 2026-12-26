"use client";
import { useState } from "react";
import Link from "next/link";
import { keywordVerdict, type KeywordReport } from "@/lib/analysis";
import { DEFAULT_PERIOD, DEFAULT_REGION, REGIONS_GLOBAL, periodLabel, toPeriod, type PeriodId } from "@/lib/options";
import { Bar, BandScale, CopyButton, ErrorBox, Group, Headline, Legend, LevelPill, Loading, PageHead, PeriodSelect, RegionSelect, ScoreRing, SearchForm, Stat, Tabs, VideoThumb, band, toneText, useApi, useOnLoad, syncUrl } from "../ui";
import { rate } from "@/lib/rate";
import { ago, dur, fmt } from "../format";

type Resp = {
  period: PeriodId;
  report: KeywordReport;
  related: string[];
  topTags: { tag: string; count: number }[];
  videos: { id: string; title: string; thumbnail: string; channelId: string; channelTitle: string; subscribers: number; views: number; viewsPerDay: number; engagement: number; publishedAt: string; duration: number }[];
};

const verdictColor = (s: number) => (s >= 60 ? "text-good" : s >= 30 ? "text-brand-deep" : "text-bad");

export default function Keywords() {
  const [q, setQ] = useState("");
  const [region, setRegion] = useState<string>(DEFAULT_REGION);
  const [period, setPeriod] = useState<PeriodId>(DEFAULT_PERIOD);
  const [tab, setTab] = useState<"related" | "tags" | "top">("related");
  const { data, error, loading, run } = useApi<Resp>();
  const go = (kw: string, reg = region, per = period) => {
    setQ(kw);
    syncUrl({ q: kw, region: reg, period: per });
    const lang = REGIONS_GLOBAL.find((r) => r.code === reg)?.lang ?? "en";
    run(`/api/keyword?q=${encodeURIComponent(kw)}&region=${reg}&lang=${lang}&period=${per}`);
  };
  useOnLoad((p) => {
    const reg = p.get("region") || DEFAULT_REGION;
    setRegion(reg);
    const per = toPeriod(p.get("period"));
    setPeriod(per);
    const kw = p.get("q");
    if (kw) go(kw, reg, per);
  });

  const r = data?.report;
  const v = r ? { ...keywordVerdict(r.overall), c: verdictColor(r.overall) } : null;
  return (
    <>
      <PageHead kicker="კვლევა" title="საკვანძო სიტყვების კვლევა">
        ჩაწერე თემა ისე, როგორც მაყურებელი ეძებს. მიიღებ მოთხოვნის, კონკურენციის და საერთო ქულას, დაკავშირებულ ძიებებს და ტოპ ვიდეოების ტეგებს.
        <SearchForm placeholder="მაგ: youtube არხის გახსნა" value={q} onChange={setQ} onSubmit={(s) => go(s)} loading={loading} extra={<><RegionSelect global value={region} onChange={setRegion} /><PeriodSelect value={period} onChange={(p) => { setPeriod(p); if (data) go(data.report.keyword, region, p); }} /></>} />
      </PageHead>
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        {data && !loading && !data.videos.length && <p role="status" className="card mt-8 p-5">ამ ფრაზაზე ვიდეო ვერ მოიძებნა ({periodLabel(data.period)}). აირჩიე უფრო გრძელი პერიოდი ან სხვა ფრაზა.</p>}
        {error && <ErrorBox message={error} />}
        {loading && <Loading />}
        {r && data && !loading && data.videos.length > 0 && (
          <div className="mt-8 grid gap-6">
            <div className="card overflow-hidden">
              <div className="grid md:grid-cols-3 md:divide-x divide-line">
                <Headline label="საერთო ქულა" value={r.overall} note={<><b className="text-ink">{band(r.overall).label}</b> · 30+ = მწვანე შუქი</>}>
                  <div className="flex items-center gap-4 mt-2">
                    <ScoreRing value={r.overall} label="" size={110} />
                    <div><p className="text-3xl font-bold tabular" style={{ color: band(r.overall).color }}>{band(r.overall).label}</p></div>
                  </div>
                  <BandScale value={r.overall} />
                </Headline>
                <Headline label="ძიების მოთხოვნა" value={r.demand} note={`${fmt(r.medianViewsPerDay)} ნახვა დღეში ტოპ ვიდეოებზე`}>
                  <div className="flex items-center gap-3 mt-3"><p className="text-5xl font-bold tabular" style={{ color: band(r.demand).color }}>{r.demand}</p><LevelPill value={r.demand} /></div>
                  <BandScale value={r.demand} />
                </Headline>
                <Headline label="კონკურენცია" value={r.competition} note={`ტოპ არხების მედიანა: ${fmt(r.medianSubs)} გამომწერი`}>
                  <div className="flex items-center gap-3 mt-3"><p className="text-5xl font-bold tabular" style={{ color: band(r.competition, true).color }}>{r.competition}</p><LevelPill value={r.competition} invert /></div>
                  <BandScale value={r.competition} invert />
                </Headline>
              </div>
              <div className="border-t border-line bg-paper px-5 sm:px-6 py-4 flex flex-wrap items-center gap-x-6 gap-y-3">
                <div className="min-w-0 flex-1"><p className={`font-caps text-xl ${v!.c}`}>{v!.t}</p><p className="text-muted">{v!.d}</p></div>
                <div className="flex flex-wrap gap-2">
                  <Link className="chip hover:border-brand" href={`/titles?q=${encodeURIComponent(r.keyword)}`}>სათაურები ამ თემაზე →</Link>
                  <Link className="chip hover:border-brand" href={`/niche?topics=${encodeURIComponent(r.keyword)}&region=${region}&period=${data.period}`}>ნიშის ვალიდაცია →</Link>
                </div>
              </div>
            </div>

            <Group title="ბაზრის სურათი" hint={`ტოპ ${data.videos.length} ვიდეოს მიხედვით · ${periodLabel(data.period)}`}>
              <Stat label="ნახვები (მედიანა)" value={fmt(r.medianViews)} hint={`${fmt(r.medianViewsPerDay)} ნახვა დღეში`} />
              <Stat label="ტოპ არხების ზომა (მედიანა)" value={fmt(r.medianSubs)} rating={rate.competitors(r.medianSubs)} hint="გამომწერი" />
              <Stat label="პატარა არხების გამარჯვება" value={`${r.smallChannelWins}/${data.videos.length}`} hint="< 100K გამომწერით, საშუალოზე მეტი ნახვით" rating={rate.smallWins(r.smallChannelWins)} meter={{ value: r.smallChannelWins, max: 10 }} />
              <Stat label="ზუსტი ფრაზა სათაურში" value={`${r.titleMatchShare}%`} hint={data.period === "2y" || data.period === "all" ? `ახალი ვიდეოები (< 1 წელი): ${r.freshShare}%` : undefined} />
            </Group>
            <Legend />

            <div className="card px-2 sm:px-4 pb-5">
              <Tabs value={tab} onChange={setTab} tabs={[
                { id: "related", label: "დაკავშირებული ძიებები", count: data.related.length },
                { id: "tags", label: "ტეგები", count: data.topTags.length },
                { id: "top", label: "ვინ არის ტოპში", count: data.videos.length },
              ]} />
              <div className="pt-5 px-2 sm:px-2">
                {tab === "related" && (
                  <>
                    <div className="flex justify-end mb-3">{data.related.length ? <CopyButton text={data.related.join("\n")} /> : null}</div>
                    {data.related.length ? (
                      <div className="flex flex-wrap gap-2">
                        {data.related.map((s) => <button key={s} className="chip hover:border-brand hover:text-brand-deep" onClick={() => go(s)}>{s}</button>)}
                      </div>
                    ) : <p className="text-muted">YouTube-მა მინიშნებები არ დააბრუნა: ეს ხშირად ნიშნავს, რომ ფრაზას ცოტა ეძებს.</p>}
                    <p className="text-sm text-muted mt-4">YouTube-ის ძიების მინიშნებები: ზუსტად ის, რასაც ხალხი წერს. დააჭირე ფრაზას ანალიზისთვის.</p>
                  </>
                )}
                {tab === "tags" && (
                  <>
                    <div className="flex justify-end mb-3">{data.topTags.length ? <CopyButton text={data.topTags.map((t) => t.tag).join(", ")} label="ყველას კოპირება" /> : null}</div>
                    {data.topTags.length ? (
                      <div className="grid gap-2 max-w-2xl">
                        {data.topTags.slice(0, 14).map((t) => (
                          <div key={t.tag} className="grid grid-cols-[1fr_140px_32px] items-center gap-3 text-[15px]">
                            <span className="truncate">{t.tag}</span><Bar value={t.count} max={data.topTags[0].count} /><span className="text-muted text-right tabular">{t.count}</span>
                          </div>
                        ))}
                      </div>
                    ) : <p className="text-muted">ტოპ ვიდეოებს ტეგები არ აქვთ.</p>}
                  </>
                )}
                {tab === "top" && (
                  <ul className="divide-y divide-line/60">
                    {data.videos.map((x, i) => (
                      <li key={x.id} className="py-3 flex gap-4 items-center">
                        <span className="w-6 text-muted font-semibold tabular">{i + 1}</span>
                        <VideoThumb id={x.id} src={x.thumbnail} title={x.title} duration={dur(x.duration)} />
                        <div className="min-w-0 flex-1">
                          <a href={`https://www.youtube.com/watch?v=${x.id}`} target="_blank" rel="noreferrer" className="font-semibold leading-snug line-clamp-2 hover:text-brand-deep">{x.title}</a>
                          <Link href={`/channel?q=${x.channelId}&period=${data.period}`} className="text-sm text-muted hover:text-brand-deep">{x.channelTitle} · {fmt(x.subscribers)} გამომწერი</Link>
                          <p className="text-sm text-muted mt-1 tabular">{fmt(x.views)} ნახვა · {fmt(x.viewsPerDay)}/დღე · {ago(x.publishedAt)} · ჩართულობა <b className={toneText(rate.engagement(x.engagement).tone)}>{x.engagement}%</b></p>
                        </div>
                        <Link href={`/video?q=${x.id}`} className="hidden sm:inline-flex chip hover:border-brand">აუდიტი</Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
