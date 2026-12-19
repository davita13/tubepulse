"use client";
import { useCallback, useEffect, useState } from "react";
import Icon from "../Icon";
import { Badge, Bar, ErrorBox, Legend, Loading, PageHead, Section, Stat, Trend, toneText } from "../ui";
import { rate } from "@/lib/rate";
import { dur, fmt } from "../format";
import LineChart from "./LineChart";

type Row = Record<string, number | string>;
type Me = { configured: boolean; user: { channelId: string; title: string; thumbnail: string } | null };
type Overview = {
  range: { days: number; start: string; end: string };
  totals: Row; prev: Row; daily: Row[]; traffic: Row[];
  videos: (Row & { id: string; title: string; thumbnail: string; duration: number })[];
};
type Reach = {
  status: "ready" | "pending"; impressions: number; ctr: number | null;
  daily: { date: string; impressions: number; ctr: number }[];
  videos: { id: string; title: string; impressions: number; ctr: number }[];
};
type VideoDetail = {
  video: { id: string; title: string; thumbnail: string; duration: number };
  totals: Row; points: { t: number; watch: number; rel: number }[];
  drops: { t: number; drop: number; sec: number }[];
  hook: { s15: number | null; s30: number | null }; relAvg: number | null; traffic: Row[];
};

const TRAFFIC: Record<string, string> = {
  YT_SEARCH: "YouTube ძიება", RELATED_VIDEO: "შემოთავაზებული ვიდეოები", SUBSCRIBER: "მთავარი გვერდი / გამომწერები",
  BROWSE: "მთავარი გვერდი", YT_CHANNEL: "არხის გვერდი", EXT_URL: "გარე ბმულები", NOTIFICATION: "შეტყობინებები",
  PLAYLIST: "პლეილისტები", YT_PLAYLIST_PAGE: "პლეილისტის გვერდი", SHORTS: "Shorts feed", NO_LINK_OTHER: "პირდაპირი / უცნობი",
  YT_OTHER_PAGE: "YouTube-ის სხვა გვერდები", END_SCREEN: "ბოლო ეკრანი", ANNOTATION: "ბარათები", HASHTAGS: "ჰეშთეგები",
  SOUND_PAGE: "ხმის გვერდი", LIVE_REDIRECT: "Live გადამისამართება", CAMPAIGN_CARD: "კამპანიის ბარათი",
  ADVERTISING: "რეკლამა", PROMOTED: "Promote", VIDEO_REMIXES: "რემიქსები", NO_LINK_EMBEDDED: "ჩაშენებული ვიდეო",
};
// Lesson 5.3 – unofficial 2026 niche ranges (CTRpilot), %.
const NICHES: [string, number, number][] = [
  ["განათლება", 2.9, 7.4], ["გეიმინგი", 3.8, 9.2], ["სილამაზე", 3.5, 8.4], ["კულინარია", 3.4, 8.1], ["ფინანსები", 3.1, 8.0],
  ["ფიტნესი", 3.2, 7.6], ["სპორტი", 2.9, 7.5], ["პირადი განვითარება", 2.8, 7.1], ["მოგზაურობა", 2.8, 7.2],
  ["ტექნოლოგია", 2.6, 7.3], ["DIY", 2.5, 6.8], ["მეცნიერება", 2.4, 6.5],
];
const PERIODS = [7, 28, 90, 365];
const n = (v: unknown) => Number(v ?? 0) || 0;
const pct = (v: number, d = 1) => `${(v * 100).toFixed(d)}%`;
const day = (s: string) => { const [, m, d] = s.split("-"); return `${+d}/${+m}`; };

async function getJson<T>(url: string): Promise<T> {
  const r = await fetch(url, { cache: "no-store" });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error ?? "შეცდომა");
  return j as T;
}

export default function MyChannel() {
  const [me, setMe] = useState<Me | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [days, setDays] = useState(28);
  const [ov, setOv] = useState<Overview | null>(null);
  const [reach, setReach] = useState<Reach | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [vid, setVid] = useState<VideoDetail | null>(null);
  const [vidLoading, setVidLoading] = useState<string | null>(null);
  const [vidError, setVidError] = useState<string | null>(null);
  const [niche, setNiche] = useState(0);

  const load = useCallback(async (d: number) => {
    setLoading(true); setError(null);
    try { setOv(await getJson<Overview>(`/api/my/overview?days=${d}`)); } catch (e) { setError((e as Error).message); setOv(null); }
    finally { setLoading(false); }
    getJson<Reach>(`/api/my/reach?days=${d}`).then(setReach).catch(() => setReach(null));
  }, []);

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const err = p.get("error");
    if (err) history.replaceState(null, "", "/my");
    getJson<Me>("/api/my/me").then((m) => { setAuthError(err); setMe(m); if (m.user) load(28); }).catch(() => setMe({ configured: false, user: null }));
  }, [load]);



  const openVideo = async (id: string) => {
    setVidLoading(id); setVidError(null);
    try { setVid(await getJson<VideoDetail>(`/api/my/video?id=${id}`)); document.getElementById("retention")?.scrollIntoView({ behavior: "smooth" }); }
    catch (e) { setVidError((e as Error).message); }
    finally { setVidLoading(null); }
  };

  const logout = async () => { await fetch("/api/auth/logout", { method: "POST" }); setMe({ configured: true, user: null }); setOv(null); setReach(null); setVid(null); };

  return (
    <>
      <PageHead kicker="ჩემი არხი · YouTube Analytics" title="შენი არხის დახურული ციფრები">
        ყურების დრო, AVD/AVP, retention გრაფიკი, ტრაფიკის წყაროები და CTR, DG-ის გაკვეთილების ნორმებთან შედარებით.
      </PageHead>
      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8">
        {authError && <ErrorBox message={authError} />}
        {!me && <Loading />}
        {me && !me.configured && (
          <div className="card p-6 mt-2 max-w-2xl">
            <h2 className="font-caps text-xl">Google-ით შესვლა ჯერ არ არის ჩართული</h2>
            <p className="text-muted mt-2 leading-relaxed">საიტის ადმინისტრატორმა Vercel-ში უნდა დაამატოს <code>GOOGLE_CLIENT_ID</code> და <code>GOOGLE_CLIENT_SECRET</code>, შემდეგ Redeploy.</p>
          </div>
        )}
        {me?.configured && !me.user && (
          <div className="card p-6 sm:p-8 mt-2 max-w-2xl">
            <h2 className="font-caps text-2xl">შედი შენი YouTube არხით</h2>
            <p className="text-muted mt-3 leading-relaxed">ვკითხულობთ მხოლოდ სტატისტიკას (read-only). ვერაფერს შევცვლით შენს არხზე, ვიდეოებს არ ვინახავთ და შესვლის ინფორმაცია მხოლოდ შენს ბრაუზერშია დაშიფრული.</p>
            <a href="/api/auth/login" className="btn-primary mt-6 inline-flex">Google-ით შესვლა<Icon name="arrow" className="w-4 h-4" /></a>
          </div>
        )}
        {me?.user && (
          <>
            <div className="flex flex-wrap items-center gap-4 justify-between">
              <div className="flex items-center gap-3">
                {me.user.thumbnail && <img src={me.user.thumbnail} alt="" className="w-12 h-12 rounded-full border border-line" />}
                <div><p className="font-bold text-lg">{me.user.title}</p><p className="text-sm text-muted">{ov ? `${ov.range.start} — ${ov.range.end}` : "იტვირთება…"}</p></div>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <div className="inline-flex rounded-xl border border-line bg-white p-1" role="group" aria-label="პერიოდი">
                  {PERIODS.map((p) => (
                    <button key={p} onClick={() => { setDays(p); load(p); }} aria-pressed={days === p}
                      className={`px-3 py-1.5 rounded-lg text-sm font-semibold ${days === p ? "bg-brand text-white" : "text-muted hover:text-ink"}`}>{p} დღე</button>
                  ))}
                </div>
                <button onClick={logout} className="chip hover:border-brand">გასვლა</button>
              </div>
            </div>
            {error && <ErrorBox message={error} />}
            {loading && !ov && <Loading />}
            {ov && <Dashboard ov={ov} reach={reach} niche={niche} setNiche={setNiche} openVideo={openVideo} vidLoading={vidLoading} />}
            <div id="retention" className="scroll-mt-24">
              {vidError && <ErrorBox message={vidError} />}
              {vid && <Retention v={vid} close={() => setVid(null)} />}
            </div>
          </>
        )}
      </div>
    </>
  );
}

function Dashboard({ ov, reach, niche, setNiche, openVideo, vidLoading }: {
  ov: Overview; reach: Reach | null; niche: number; setNiche: (i: number) => void; openVideo: (id: string) => void; vidLoading: string | null;
}) {
  const t = ov.totals, p = ov.prev;
  const net = n(t.subscribersGained) - n(t.subscribersLost), netPrev = n(p.subscribersGained) - n(p.subscribersLost);
  const trafficTotal = ov.traffic.reduce((a, r) => a + n(r.views), 0) || 1;
  const ctrByVideo = new Map((reach?.videos ?? []).map((v) => [v.id, v]));
  const [lo, hi] = [NICHES[niche][1] / 100, NICHES[niche][2] / 100];
  const ctr = reach?.ctr ?? null;
  const ctrVerdict = ctr == null ? null : ctr < lo ? { c: "text-bad", t: "ნიშის ქვედა ზღვარზე დაბალია: სათაური და thumbnail-ი გადახედე (6.6)." } : ctr > hi ? { c: "text-good", t: "ნიშის ზედა ზღვარზე მაღალია: შესანიშნავი შეფუთვაა." } : { c: "text-ink", t: "ნიშის ნორმალურ დიაპაზონშია." };

  return (
    <div className="mt-6 grid grid-cols-1 gap-6 [&>*]:min-w-0">
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <Stat label="ნახვები" value={fmt(n(t.views))} rating={rate.change(n(t.views), n(p.views))} hint={<Trend now={n(t.views)} before={n(p.views)} />} />
        <Stat label="ყურების დრო (სთ)" value={fmt(Math.round(n(t.estimatedMinutesWatched) / 60))} rating={rate.change(n(t.estimatedMinutesWatched), n(p.estimatedMinutesWatched))} hint={<Trend now={n(t.estimatedMinutesWatched)} before={n(p.estimatedMinutesWatched)} />} />
        <Stat label="AVD (საშ. ყურება)" value={dur(Math.round(n(t.averageViewDuration)))} rating={rate.change(n(t.averageViewDuration), n(p.averageViewDuration))} hint={<Trend now={n(t.averageViewDuration)} before={n(p.averageViewDuration)} />} />
        <Stat label="AVP (% ვიდეოდან)" value={`${n(t.averageViewPercentage).toFixed(1)}%`} rating={rate.avp(n(t.averageViewPercentage))} meter={{ value: n(t.averageViewPercentage), max: 100 }} hint={<Trend now={n(t.averageViewPercentage)} before={n(p.averageViewPercentage)} />} />
        <Stat label="წმინდა გამომწერები" value={`${net >= 0 ? "+" : ""}${fmt(net)}`} rating={rate.net(net)} hint={<Trend now={net} before={netPrev} />} />
      </div>
      <Legend />

      <Section title="ნახვები დღეების მიხედვით">
        <LineChart ariaLabel="ნახვები დღეების მიხედვით" fmtY={(v) => fmt(Math.round(v))}
          data={ov.daily.map((d, i) => ({ x: i, y: n(d.views), label: day(String(d.day)) }))} />
      </Section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 [&>*]:min-w-0">
        <Section title="საიდან მოდიან მაყურებლები">
          <ul className="grid gap-3">
            {ov.traffic.slice(0, 10).map((r) => {
              const share = n(r.views) / trafficTotal;
              return (
                <li key={String(r.insightTrafficSourceType)}>
                  <div className="flex justify-between text-[15px] mb-1"><span>{TRAFFIC[String(r.insightTrafficSourceType)] ?? String(r.insightTrafficSourceType)}</span><span className="tabular text-muted">{fmt(n(r.views))} · <b className="text-ink">{pct(share, 0)}</b></span></div>
                  <Bar value={share} max={1} />
                </li>
              );
            })}
          </ul>
          <p className="text-sm text-muted mt-4">ძიებიდან მოსული ტრაფიკი SEO-ზეა დამოკიდებული (8.12), შემოთავაზებული და მთავარი გვერდი კი CTR-სა და retention-ზე.</p>
        </Section>

        <Section title="Impressions და CTR" right={<select className="input !w-auto !py-1.5 text-sm" value={niche} onChange={(e) => setNiche(+e.target.value)} aria-label="ნიშა">{NICHES.map(([l], i) => <option key={l} value={i}>{l}</option>)}</select>}>
          {!reach && <div className="skeleton h-40" />}
          {reach?.status === "pending" && (
            <div className="rounded-xl bg-brand-soft border border-brand-tint/60 p-4 text-[15px] leading-relaxed">
              <b>CTR-ის მონაცემები მზადდება.</b> YouTube-ს impressions-ის ანგარიში პირველად 1–2 დღეში აქვს მზად. მერე აქ ავტომატურად გამოჩნდება.
            </div>
          )}
          {reach?.status === "ready" && (
            <>
              <div className="grid grid-cols-2 gap-4">
                <div><p className="text-sm text-muted">Impressions</p><p className="text-3xl font-bold tabular">{fmt(reach.impressions)}</p></div>
                <div><p className="text-sm text-muted">CTR</p><p className="text-3xl font-bold tabular">{ctr == null ? "—" : pct(ctr)}</p></div>
              </div>
              <div className="mt-5">
                <div className="flex justify-between text-sm text-muted mb-1"><span>ნიშის ნორმა: {NICHES[niche][1]}–{NICHES[niche][2]}%</span></div>
                <div className="relative h-3 rounded-full bg-[#f0e6d8]">
                  <div className="absolute h-3 rounded-full bg-brand-tint" style={{ left: `${(lo / 0.12) * 100}%`, width: `${((hi - lo) / 0.12) * 100}%` }} />
                  {ctr != null && <div className="absolute -top-1 w-1.5 h-5 rounded bg-ink" style={{ left: `calc(${Math.min(1, ctr / 0.12) * 100}% - 3px)` }} title={pct(ctr)} />}
                </div>
                <div className="flex justify-between text-xs text-muted mt-1 tabular"><span>0%</span><span>6%</span><span>12%</span></div>
                {ctrVerdict && <p className={`mt-3 text-[15px] font-semibold ${ctrVerdict.c} flex flex-wrap items-center gap-2`}><Badge rating={rate.ctr(ctr, lo, hi)} />{ctrVerdict.t}</p>}
              </div>
              {reach.daily.length > 1 && <div className="mt-4"><LineChart ariaLabel="CTR დღეების მიხედვით" height={160} fmtY={(v) => pct(v)} data={reach.daily.map((d, i) => ({ x: i, y: d.ctr, label: day(d.date) }))} /></div>}
            </>
          )}
          <p className="text-xs text-muted mt-4 leading-relaxed">ნორმები არაოფიციალურია (CTRpilot 2026, გაკვეთილი 5.3). YouTube-ის თქმით, არხების ნახევარს CTR 2–10% აქვს. როცა impressions იზრდება, CTR ბუნებრივად ეცემა.</p>
        </Section>
      </div>

      <Section title="ტოპ ვიდეოები ამ პერიოდში">
        <p className="text-sm text-muted -mt-2 mb-4">დააჭირე ვიდეოს retention გრაფიკის სანახავად.</p>
        <div className="overflow-x-auto -mx-2">
          <table className="w-full text-[15px] min-w-[720px]">
            <thead><tr className="text-left text-sm text-muted border-b border-line">
              <th className="py-2 px-2 font-medium">ვიდეო</th><th className="px-2 font-medium text-right">ნახვები</th><th className="px-2 font-medium text-right">AVD</th>
              <th className="px-2 font-medium text-right">AVP</th><th className="px-2 font-medium text-right">CTR</th><th className="px-2 font-medium text-right">+გამომწ.</th><th />
            </tr></thead>
            <tbody>
              {ov.videos.map((v) => {
                const c = ctrByVideo.get(v.id);
                return (
                  <tr key={v.id} className="border-b border-line/60 last:border-0 hover:bg-paper cursor-pointer" onClick={() => openVideo(v.id)}>
                    <td className="py-2 px-2"><div className="flex items-center gap-3 min-w-0">
                      {v.thumbnail && <img src={v.thumbnail} alt="" className="w-20 aspect-video object-cover rounded-md shrink-0" />}
                      <span className="line-clamp-2">{v.title}</span></div></td>
                    <td className="px-2 text-right tabular">{fmt(n(v.views))}</td>
                    <td className="px-2 text-right tabular">{dur(Math.round(n(v.averageViewDuration)))}</td>
                    <td className={`px-2 text-right tabular font-semibold ${toneText(rate.avp(n(v.averageViewPercentage)).tone)}`}>{n(v.averageViewPercentage).toFixed(0)}%</td>
                    <td className={`px-2 text-right tabular font-semibold ${c ? toneText(rate.ctr(c.ctr, lo, hi).tone) : ""}`}>{c ? pct(c.ctr) : "—"}</td>
                    <td className="px-2 text-right tabular">{fmt(n(v.subscribersGained))}</td>
                    <td className="px-2 text-right"><span className="chip !py-1 whitespace-nowrap">{vidLoading === v.id ? "…" : "Retention"}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!ov.videos.length && <p className="text-muted">ამ პერიოდში ნახვები არ არის.</p>}
      </Section>
    </div>
  );
}

function Retention({ v, close }: { v: VideoDetail; close: () => void }) {
  const avp = n(v.totals.averageViewPercentage);
  const s30 = v.hook.s30;
  const tips: string[] = [];
  if (s30 != null && s30 < 0.6) tips.push(`30 წამზე მაყურებლის მხოლოდ ${pct(s30, 0)} რჩება. პირველი 15 წამი გააძლიერე: დაპირება → მტკიცებულება → ღია კითხვა (6.6).`);
  if (s30 != null && s30 >= 0.7) tips.push(`ძლიერი ჰუკი: 30 წამზე ${pct(s30, 0)} რჩება. ამ ინტროს ფორმულა სხვა ვიდეოებშიც გამოიყენე.`);
  if (avp && avp < 35) tips.push(`AVP ${avp.toFixed(0)}%: ვიდეოს შუა ნაწილი გაამოკლე და ყოველ 60–90 წამში ახალი „ღია კითხვა“ ჩასვი (5.4).`);
  if (v.relAvg != null && v.relAvg < 0.4) tips.push("მსგავსი სიგრძის YouTube ვიდეოებთან შედარებით retention საშუალოზე დაბალია.");
  if (v.relAvg != null && v.relAvg > 0.6) tips.push("მსგავსი სიგრძის YouTube ვიდეოებთან შედარებით retention საშუალოზე მაღალია.");
  const pts = v.points.map((p) => ({ x: p.t, y: p.watch, label: dur(Math.round(p.t * v.video.duration)) }));
  const yMax = 1;
  return (
    <section className="card p-5 sm:p-6 mt-6">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          {v.video.thumbnail && <img src={v.video.thumbnail} alt="" className="w-28 aspect-video object-cover rounded-lg shrink-0" />}
          <div className="min-w-0"><p className="text-sm text-brand-deep font-semibold">Retention · გაკვეთილი 5.5</p><h2 className="font-bold text-lg line-clamp-2">{v.video.title}</h2></div>
        </div>
        <button onClick={close} className="chip" aria-label="დახურვა"><Icon name="x" className="w-4 h-4" /></button>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-5">
        <Stat label="ნახვები" value={fmt(n(v.totals.views))} />
        <Stat label="AVD" value={dur(Math.round(n(v.totals.averageViewDuration)))} hint={`ხანგრძლივობა ${dur(v.video.duration)}`} />
        <Stat label="AVP" value={`${avp.toFixed(1)}%`} rating={rate.avp(avp)} meter={{ value: avp, max: 100 }} />
        <Stat label="დარჩა 30 წამზე" value={s30 == null ? "—" : pct(s30, 0)} rating={rate.hook(s30)} meter={s30 == null ? undefined : { value: s30, max: 1 }} hint={v.hook.s15 != null ? `15 წამზე: ${pct(v.hook.s15, 0)}` : undefined} />
      </div>
      <div className="mt-6">
        <p className="text-sm text-muted mb-2">რამდენი % უყურებს ვიდეოს თითოეულ მომენტში (100%-ზე მაღლა = ხელახლა უყურებენ)</p>
        {pts.length > 1 ? <LineChart ariaLabel="retention გრაფიკი" data={pts} yMax={yMax} ref100 fmtY={(y) => pct(y, 0)} /> : <p className="text-muted">retention-ის მონაცემები ჯერ არ არის (ახალ ან ძალიან მცირე ნახვების ვიდეოს არ აქვს).</p>}
      </div>
      <div className="grid md:grid-cols-2 gap-6 mt-6">
        <div>
          <h3 className="font-bold mb-2">სად ტოვებენ ყველაზე მეტად</h3>
          {v.drops.length ? <ul className="grid gap-2">{v.drops.map((d) => (
            <li key={d.t} className="flex justify-between rounded-lg bg-paper px-3 py-2"><span className="tabular font-semibold">{dur(d.sec)}</span><span className="text-bad tabular">−{pct(d.drop)}</span></li>
          ))}</ul> : <p className="text-muted">—</p>}
          <p className="text-sm text-muted mt-2">გადახედე ამ მომენტებს: ხშირად აქ არის გრძელი შესავალი, თემიდან გადახვევა ან მოსაწყენი პაუზა.</p>
        </div>
        <div>
          <h3 className="font-bold mb-2">რჩევები</h3>
          {tips.length ? <ul className="grid gap-2 list-disc pl-5 text-[15px] leading-relaxed">{tips.map((t) => <li key={t}>{t}</li>)}</ul> : <p className="text-muted">მონაცემები ნორმის ფარგლებშია.</p>}
        </div>
      </div>
    </section>
  );
}
