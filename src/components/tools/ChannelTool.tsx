"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { Bar, CopyButton, ErrorBox, Group, Legend, Loading, PageHead, PeriodSelect, SearchForm, Stat, Tabs, VideoThumb, toneText, useApi, useOnLoad, syncUrl } from "../ui";
import { DEFAULT_PERIOD, periodLabel, toPeriod, type PeriodId } from "@/lib/options";
import { OUTLIER_MEGA_X, OUTLIER_X, rate } from "@/lib/rate";
import { ago, dur, fmt } from "../format";

type V = { id: string; title: string; thumbnail: string; publishedAt: string; duration: number; views: number; likes: number; comments: number; viewsPerDay: number; engagement: number; outlier: number; tags: string[] };
type Resp = {
  period: PeriodId;
  channel: { id: string; title: string; handle?: string; description: string; thumbnail: string; banner?: string; country?: string; publishedAt: string; subscribers: number; hiddenSubscribers: boolean; views: number; videoCount: number; keywords: string[] };
  stats: { analysed: number; medianViews: number; avgViews: number; medianLong: number; medianShorts: number; longCount: number; shortsCount: number; engagement: number; uploadsPerWeek: number; daysSinceLast: number | null; outliers: number; viewsPerSub: number | null; weekday: { day: number; count: number; avgViews: number }[]; topTags: { tag: string; count: number }[] };
  videos: V[];
};
const DAYS = ["კვირა", "ორშაბათი", "სამშაბათი", "ოთხშაბათი", "ხუთშაბათი", "პარასკევი", "შაბათი"];
type Sort = "recent" | "views" | "outlier" | "engagement";

export default function ChannelTool() {
  const [q, setQ] = useState("");
  const [period, setPeriod] = useState<PeriodId>(DEFAULT_PERIOD);
  const [sort, setSort] = useState<Sort>("outlier");
  const [tab, setTab] = useState<"videos" | "tags">("videos");
  const { data, error, loading, run } = useApi<Resp>();
  const go = (s: string, per = period) => { setQ(s); syncUrl({ q: s, period: per }); run(`/api/channel?q=${encodeURIComponent(s)}&period=${per}`); };
  useOnLoad((p) => { const s = p.get("q"), per = toPeriod(p.get("period")); setPeriod(per); if (s) go(s, per); });

  const videos = useMemo(() => {
    const v = [...(data?.videos ?? [])];
    if (sort === "views") v.sort((a, b) => b.views - a.views);
    if (sort === "outlier") v.sort((a, b) => b.outlier - a.outlier);
    if (sort === "engagement") v.sort((a, b) => b.engagement - a.engagement);
    return v;
  }, [data, sort]);

  const c = data?.channel, s = data?.stats;
  const maxDay = s ? Math.max(...s.weekday.map((d) => d.avgViews), 1) : 1;
  return (
    <>
      <PageHead kicker="კონკურენტები" title="არხის ანალიზი">
        ჩასვი არხის ბმული, @handle ან სახელი. ნახავ არჩეულ პერიოდში ატვირთული ვიდეოების სტატისტიკას (200-მდე ვიდეო), ატვირთვის რიტმს და outlier ვიდეოებს: იმას, რაც ამ არხზე მედიანაზე 50-ჯერ და მეტად იმუშავა.
        <SearchForm placeholder="მაგ: @mkbhd ან youtube.com/@..." value={q} onChange={setQ} onSubmit={(s) => go(s)} loading={loading} extra={<PeriodSelect value={period} onChange={(p) => { setPeriod(p); if (data) go(data.channel.id, p); }} />} />
      </PageHead>
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        {error && <ErrorBox message={error} />}
        {loading && <Loading />}
        {c && s && !loading && (
          <div className="mt-8 grid gap-6">
            <div className="card overflow-hidden">
              {c.banner && <div className="h-28 sm:h-40 bg-cover bg-center" style={{ backgroundImage: `url(${c.banner}=w1600)` }} />}
              <div className="p-6 flex flex-col sm:flex-row gap-5 sm:items-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={c.thumbnail} alt={c.title} className="w-20 h-20 rounded-full border-4 border-white shadow -mt-0 sm:-mt-12 bg-white" />
                <div className="flex-1 min-w-0">
                  <h2 className="font-caps text-2xl">{c.title}</h2>
                  <p className="text-muted">{c.handle} {c.country && `· ${c.country}`} · შეიქმნა {new Date(c.publishedAt).getFullYear()}</p>
                </div>
                <a href={`https://www.youtube.com/channel/${c.id}`} target="_blank" rel="noreferrer" className="btn-primary">YouTube-ზე</a>
              </div>
            </div>
            <Group title="არხის ზომა">
              <Stat label="გამომწერები" value={c.hiddenSubscribers ? "დამალულია" : fmt(c.subscribers)} />
              <Stat label="ნახვები სულ" value={fmt(c.views)} />
              <Stat label="ვიდეოები" value={fmt(c.videoCount)} hint={`ანალიზი: ${s.analysed} ვიდეო`} />
              <Stat label="ნახვა / გამომწერი" value={s.viewsPerSub !== null ? `${s.viewsPerSub}%` : "—"} rating={rate.reach(s.viewsPerSub)} meter={s.viewsPerSub !== null ? { value: s.viewsPerSub, max: 50 } : undefined} hint="რამდენ % აღწევს ტიპური ვიდეო" />
            </Group>
            {s.analysed === 0 ? (
              <p role="status" className="card p-5">ამ პერიოდში ({periodLabel(data.period)}) არხს ვიდეო არ აუტვირთავს.{s.daysSinceLast !== null && ` ბოლო ვიდეო ${s.daysSinceLast} დღის წინ დაიდო.`} ძველი ვიდეოების სანახავად აირჩიე უფრო გრძელი პერიოდი.</p>
            ) : (<>
            <Group title="შესრულება" hint={periodLabel(data.period)}>
              <Stat label="ნახვები ვიდეოზე (მედიანა)" value={fmt(s.medianViews)} hint={`საშუალო ${fmt(s.avgViews)}`} />
              <Stat label={`${OUTLIER_X}x+ outlier ვიდეოები`} value={s.outliers} hint={`მედიანაზე ${OUTLIER_X}-ჯერ და მეტი ნახვა`} rating={rate.outliers(s.outliers)} />
              <Stat label="ჩართულობა (მედიანა)" value={`${s.engagement}%`} rating={rate.engagement(s.engagement)} meter={{ value: s.engagement, max: 8 }} hint="(მოწონება + კომენტარი) / ნახვა" />
              <Stat label="გრძელი vs Shorts" value={`${s.longCount} / ${s.shortsCount}`} hint={`მედიანა: ${fmt(s.medianLong)} / ${fmt(s.medianShorts)}`} />
            </Group>
            <Group title="რიტმი" cols={3} start>
              <Stat label="ატვირთვის სიხშირე" value={`${s.uploadsPerWeek}/კვ.`} rating={rate.cadence(s.uploadsPerWeek, s.daysSinceLast)} meter={{ value: s.uploadsPerWeek, max: 3 }} hint={s.daysSinceLast !== null ? `ბოლო ვიდეო ${s.daysSinceLast} დღის წინ` : undefined} />
              <div className="card p-5 col-span-2">
                <p className="text-sm text-muted mb-3">რომელ დღეს ტვირთავს (საშ. ნახვები, UTC)</p>
                <div className="grid gap-1.5">
                  {[1, 2, 3, 4, 5, 6, 0].map((i) => { const d = s.weekday[i]; return (
                    <div key={i} className="grid grid-cols-[84px_1fr_88px] gap-2 items-center text-sm">
                      <span>{DAYS[i]}</span><Bar value={d.avgViews} max={maxDay} /><span className="text-muted text-right tabular">{d.count} ვ. · {fmt(d.avgViews)}</span>
                    </div>); })}
                </div>
              </div>
            </Group>
            <Legend />

            <div className="card px-2 sm:px-4 pb-5">
              <Tabs value={tab} onChange={setTab} tabs={[
                { id: "videos", label: "ვიდეოები", count: videos.length },
                { id: "tags", label: "ტეგები და სიტყვები", count: s.topTags.length },
              ]} />
              <div className="pt-5 px-2">
                {tab === "videos" && (
                  <>
                    <div className="flex justify-end mb-2">
                      <select className="input !min-h-[40px] !w-auto !py-1" value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="დალაგება">
                        <option value="outlier">Outlier ქულით</option><option value="views">ნახვებით</option><option value="engagement">ჩართულობით</option><option value="recent">ახალი პირველი</option>
                      </select>
                    </div>
                    <ul className="divide-y divide-line/60">
                      {videos.map((x) => (
                        <li key={x.id} className="py-3 flex gap-4 items-center">
                          <VideoThumb id={x.id} src={x.thumbnail} title={x.title} duration={dur(x.duration)} />
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold leading-snug line-clamp-2">{x.title}</p>
                            <p className="text-sm text-muted mt-1 tabular">{fmt(x.views)} ნახვა · {fmt(x.viewsPerDay)}/დღე · {ago(x.publishedAt)} · ჩართულობა <b className={toneText(rate.engagement(x.engagement).tone)}>{x.engagement}%</b></p>
                          </div>
                          <span className={`shrink-0 rounded-full px-3 py-1 text-sm font-bold tabular ${x.outlier >= OUTLIER_MEGA_X ? "bg-green-700 text-white" : x.outlier >= OUTLIER_X ? "bg-green-600 text-white" : "bg-paper text-muted border border-line"}`} title={`ნახვები / არხის მედიანა: ≥ ${OUTLIER_X}x = outlier`}>{x.outlier >= OUTLIER_X && "✓ "}{x.outlier}x</span>
                          <Link href={`/video?q=${x.id}`} className="hidden sm:inline-flex chip hover:border-brand">აუდიტი</Link>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                {tab === "tags" && (
                  <>
                    <div className="flex justify-between items-center mb-3"><p className="font-semibold">ხშირი ტეგები</p>{s.topTags.length ? <CopyButton text={s.topTags.map((t) => t.tag).join(", ")} /> : null}</div>
                    <div className="flex flex-wrap gap-2">
                      {s.topTags.length ? s.topTags.map((t) => <Link key={t.tag} href={`/keywords?q=${encodeURIComponent(t.tag)}&period=${data.period}`} className="chip hover:border-brand">{t.tag}<span className="text-muted">{t.count}</span></Link>) : <p className="text-muted">ამ არხის ვიდეოებს ტეგები არ აქვს.</p>}
                    </div>
                    {c.keywords.length > 0 && <><p className="font-semibold mt-6 mb-2">არხის საკვანძო სიტყვები</p><div className="flex flex-wrap gap-2">{c.keywords.map((k) => <span key={k} className="chip">{k}</span>)}</div></>}
                  </>
                )}
              </div>
            </div>
            </>)}
          </div>
        )}
      </div>
    </>
  );
}
