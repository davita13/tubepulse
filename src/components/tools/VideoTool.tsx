"use client";
import { useState } from "react";
import Link from "next/link";
import type { Check } from "@/lib/analysis";
import { CheckRow, CopyButton, ErrorBox, Legend, Loading, PageHead, ScoreRing, SearchForm, Section, Stat, useApi, useOnLoad, syncUrl } from "../ui";
import { rate } from "@/lib/rate";
import { ago, dur, fmt } from "../format";

type Resp = {
  video: { id: string; title: string; description: string; channelId: string; channelTitle: string; publishedAt: string; thumbnail: string; tags: string[]; duration: number; views: number; likes: number; comments: number };
  channel: { id: string; title: string; thumbnail: string; subscribers: number; handle?: string } | null;
  keyword: string;
  metrics: { viewsPerDay: number; engagement: number; likeRate: number; commentRate: number; vsChannel: number | null; channelMedian: number };
  audit: { score: number; checks: Check[] };
};

export default function VideoTool() {
  const [q, setQ] = useState("");
  const [kw, setKw] = useState("");
  const { data, error, loading, run } = useApi<Resp>();
  const go = (s: string, k = kw) => { setQ(s); syncUrl({ q: s, kw: k }); run(`/api/video?q=${encodeURIComponent(s)}&kw=${encodeURIComponent(k)}`); };
  useOnLoad((p) => { const s = p.get("q"); const k = p.get("kw") ?? ""; setKw(k); if (s) go(s, k); });

  const v = data?.video, m = data?.metrics;
  return (
    <>
      <PageHead kicker="ატვირთვამდე და მერე" title="ვიდეოს აუდიტი">
        ჩასვი ვიდეოს ბმული. ნახავ დამალულ ტეგებს, ჩართულობას და DG-ის ატვირთვის წინა ჩამონათვლის (9.1) და აღწერის სტრუქტურის (8.12) ავტომატურ შემოწმებას.
        <SearchForm placeholder="youtube.com/watch?v=... ან youtu.be/..." value={q} onChange={setQ} onSubmit={(s) => go(s)} loading={loading}
          extra={<input className="input sm:!w-56" placeholder="მთავარი keyword (არჩევითი)" value={kw} onChange={(e) => setKw(e.target.value)} aria-label="მთავარი საკვანძო სიტყვა" />} />
      </PageHead>
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        {error && <ErrorBox message={error} />}
        {loading && <Loading />}
        {v && m && data && !loading && (
          <div className="mt-8 grid gap-6">
            <div className="card p-5 sm:p-6 grid md:grid-cols-[360px_1fr] gap-6">
              <a href={`https://www.youtube.com/watch?v=${v.id}`} target="_blank" rel="noreferrer" className="block rounded-xl overflow-hidden aspect-video bg-paper">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={v.thumbnail} alt={v.title} className="w-full h-full object-cover" />
              </a>
              <div>
                <h2 className="text-2xl font-bold leading-snug">{v.title}</h2>
                {data.channel && <Link href={`/channel?q=${data.channel.id}`} className="text-muted hover:text-brand-deep">{data.channel.title} · {fmt(data.channel.subscribers)} გამომწერი</Link>}
                <p className="text-muted mt-1">{ago(v.publishedAt)} · {dur(v.duration)} · keyword: <b className="text-ink">{data.keyword || "—"}</b></p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Link className="chip hover:border-brand" href={`/titles?q=${encodeURIComponent(data.keyword)}&t=${encodeURIComponent(v.title)}`}>სათაურის გაუმჯობესება →</Link>
                  <Link className="chip hover:border-brand" href={`/keywords?q=${encodeURIComponent(data.keyword)}`}>keyword-ის კვლევა →</Link>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <Stat label="ნახვები" value={fmt(v.views)} hint={`${fmt(m.viewsPerDay)} დღეში`} />
              <Stat label="არხის საშუალოსთან" value={m.vsChannel !== null ? `${m.vsChannel}x` : "—"} hint={`არხის მედიანა: ${fmt(m.channelMedian)}`} rating={rate.vsChannel(m.vsChannel)} />
              <Stat label="ჩართულობა" value={`${m.engagement}%`} rating={rate.engagement(m.engagement)} meter={{ value: m.engagement, max: 8 }} hint={`მოწონება ${fmt(v.likes)} (${m.likeRate}%)`} />
              <Stat label="კომენტარები" value={fmt(v.comments)} rating={rate.comments(m.commentRate)} hint={`${m.commentRate} / 1000 ნახვა`} />
            </div>
            <Legend />
            <div className="grid lg:grid-cols-[1fr_1.4fr] gap-6 items-start">
              <Section title="SEO ქულა">
                <div className="flex justify-center"><ScoreRing value={data.audit.score} label="DG ჩამონათვალი" size={150} /></div>
                <p className="text-muted mt-4 text-center">ავტომატურად შემოწმებადი პუნქტები. Thumbnail, hook და end screen თავად გადაამოწმე.</p>
              </Section>
              <Section title="შემოწმება">
                <ul>{data.audit.checks.map((c) => <CheckRow key={c.id} {...c} />)}</ul>
              </Section>
            </div>
            <div className="grid lg:grid-cols-2 gap-6">
              <Section title={`ტეგები (${v.tags.length})`} right={v.tags.length ? <CopyButton text={v.tags.join(", ")} /> : null}>
                {v.tags.length ? <div className="flex flex-wrap gap-2">{v.tags.map((t) => <Link key={t} href={`/keywords?q=${encodeURIComponent(t)}`} className="chip hover:border-brand">{t}</Link>)}</div> : <p className="text-muted">ტეგები არ აქვს.</p>}
              </Section>
              <Section title="აღწერა" right={<CopyButton text={v.description} />}>
                <p className="text-sm text-muted mb-2">პირველი 125 სიმბოლო (ჩანს ძიებაში):</p>
                <p className="rounded-xl bg-brand-soft border border-brand-tint/60 p-3 font-medium">{v.description.slice(0, 125) || "—"}</p>
                <pre className="mt-3 whitespace-pre-wrap font-sans text-[15px] text-muted max-h-72 overflow-auto">{v.description.slice(125)}</pre>
              </Section>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
