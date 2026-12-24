"use client";
import { useState } from "react";
import MultiLineChart, { SERIES_COLORS } from "./MultiLineChart";
import { REGIONS } from "@/lib/options";
import { ErrorBox, Loading, PageHead, Section, Stat, Tabs, Trend, useApi, useOnLoad, syncUrl } from "../ui";

type Report = {
  keywords: string[]; series: { t: string; v: number[] }[]; regions: { name: string; value: number }[];
  related: { top: { q: string; v: number }[]; rising: { q: string; label: string }[] }; link: string;
};
type Ideas = {
  topic: string; rising: { q: string; label: string; source: string }[]; suggestions: string[];
  matches: { title: string; traffic: string }[]; trendingNow: { title: string; traffic: string }[]; trendsAvailable: boolean;
};
const TIMES = [["now 7-d", "7 დღე"], ["today 1-m", "1 თვე"], ["today 3-m", "3 თვე"], ["today 12-m", "12 თვე"], ["today 5-y", "5 წელი"]];
const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);

export default function GoogleTrends() {
  const [kw, setKw] = useState("");
  const [geo, setGeo] = useState("");
  const [time, setTime] = useState("today 12-m");
  const [prop, setProp] = useState<"" | "youtube">("youtube");
  const [tab, setTab] = useState<"rising" | "top" | "regions">("rising");
  const [panel, setPanel] = useState(true);
  const [topic, setTopic] = useState("");
  const { data, error, loading, run } = useApi<Report>();
  const ideas = useApi<Ideas>();

  const go = (k: string, g = geo, t = time, p = prop) => {
    const list = k.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 5);
    if (!list.length) return;
    setKw(list.join(", ")); setGeo(g); setTime(t); setProp(p);
    syncUrl({ q: list.join(","), geo: g, time: t, prop: p });
    run(`/api/gtrends?q=${encodeURIComponent(list.join(","))}&geo=${g}&time=${encodeURIComponent(t)}&prop=${p}`);
  };
  const find = () => { if (topic.trim()) ideas.run(`/api/gtrends/ideas?q=${encodeURIComponent(topic.trim())}&geo=${geo}`); };
  const add = (term: string) => {
    const cur = kw.split(",").map((s) => s.trim()).filter(Boolean);
    if (cur.some((c) => c.toLowerCase() === term.toLowerCase()) || cur.length >= 5) return;
    go([...cur, term].join(", "));
  };
  useOnLoad((p) => {
    const q = p.get("q");
    if (q) go(q, p.get("geo") ?? "", p.get("time") || "today 12-m", p.get("prop") === "" ? "" : "youtube");
  });

  const names = data?.keywords ?? [];
  const labels = data?.series.map((s) => s.t) ?? [];
  const series = names.map((name, i) => ({ name, color: SERIES_COLORS[i % 5], values: data!.series.map((s) => s.v[i] ?? 0) }));

  return (
    <>
      <PageHead kicker="Google Trends" title="საძიებო ინტერესი დროში">
        შეადარე 5-მდე სიტყვა ან ფრაზა (მძიმით გამოყოფილი). მნიშვნელობები ფარდობითია: 100 არის პიკი არჩეულ პერიოდში.
        <form className="mt-6 flex flex-col sm:flex-row gap-3 max-w-4xl" onSubmit={(e) => { e.preventDefault(); go(kw); }}>
          <input className="input flex-1" value={kw} onChange={(e) => setKw(e.target.value)} placeholder="მაგ: youtube shorts, tiktok, reels" aria-label="საკვანძო სიტყვები" />
          <select className="input sm:!w-56" value={geo} onChange={(e) => { setGeo(e.target.value); if (data) go(kw, e.target.value); }} aria-label="ქვეყანა">
            <option value="">მთელი მსოფლიო</option>
            {REGIONS.map((r) => <option key={r.code} value={r.code}>{r.label}</option>)}
          </select>
          <button className="btn-primary" disabled={loading}>{loading ? "იტვირთება…" : "შედარება"}</button>
        </form>
        <div className="mt-3 flex flex-wrap gap-2">
          {TIMES.map(([id, l]) => <button key={id} onClick={() => go(kw, geo, id)} className={`chip ${time === id ? "!bg-brand !text-white !border-brand" : "hover:border-brand"}`}>{l}</button>)}
          <span className="w-px bg-line mx-1" />
          <button onClick={() => go(kw, geo, time, "youtube")} className={`chip ${prop === "youtube" ? "!bg-ink !text-white !border-ink" : "hover:border-brand"}`}>YouTube ძიება</button>
          <button onClick={() => go(kw, geo, time, "")} className={`chip ${prop === "" ? "!bg-ink !text-white !border-ink" : "hover:border-brand"}`}>Google ძიება</button>
        </div>
      </PageHead>

      <div className={`mx-auto max-w-7xl px-4 sm:px-6 pb-16 grid gap-6 items-start ${panel ? "lg:grid-cols-[1fr_340px]" : ""}`}>
        <div className="min-w-0 space-y-6">
          {error && <ErrorBox message={error} />}
          {loading && <Loading />}
          {!data && !loading && !error && <p className="text-muted">ჩაწერე სიტყვები ზემოთ ან აირჩიე შემოთავაზება მარჯვენა პანელიდან.</p>}
          {data && !loading && (
            <>
              <div className={`grid gap-4 ${names.length > 2 ? "grid-cols-2 lg:grid-cols-3" : "grid-cols-1 sm:grid-cols-2"}`}>
                {names.map((n, i) => {
                  const v = data.series.map((s) => s.v[i] ?? 0), k = Math.max(1, Math.floor(v.length / 3));
                  return (
                    <Stat key={n} label={<span className="inline-flex items-center gap-1.5"><span className="inline-block w-2.5 h-2.5 rounded-full" style={{ background: SERIES_COLORS[i % 5] }} />{n}</span>}
                      value={avg(v).toFixed(0)} meter={{ value: avg(v), max: 100 }}
                      hint={<Trend now={avg(v.slice(-k))} before={avg(v.slice(0, k))} />} />
                  );
                })}
              </div>
              <Section title="ინტერესი დროში" right={<a href={data.link} target="_blank" rel="noreferrer" className="text-sm font-semibold text-brand hover:underline">Google Trends-ში გახსნა ↗</a>}>
                <MultiLineChart labels={labels} series={series} ariaLabel="Google Trends ინტერესი დროში" />
              </Section>
              <Section title="დეტალები">
                <Tabs tabs={[{ id: "rising", label: "მზარდი მოთხოვნები", count: data.related.rising.length }, { id: "top", label: "ტოპ მოთხოვნები", count: data.related.top.length }, { id: "regions", label: "ქვეყნები", count: data.regions.length }]} value={tab} onChange={setTab} />
                <ul className="mt-4 divide-y divide-line">
                  {tab === "rising" && data.related.rising.map((r) => <li key={r.q} className="py-2.5 flex items-center gap-3"><button onClick={() => add(r.q)} className="font-semibold hover:text-brand text-left flex-1">+ {r.q}</button><span className="chip !text-good !border-good/40">{r.label}</span></li>)}
                  {tab === "top" && data.related.top.map((r) => <li key={r.q} className="py-2.5 flex items-center gap-3"><button onClick={() => add(r.q)} className="font-semibold hover:text-brand text-left flex-1">+ {r.q}</button><span className="tabular text-muted">{r.v}</span></li>)}
                  {tab === "regions" && data.regions.slice(0, 25).map((r) => <li key={r.name} className="py-2.5 flex items-center gap-3"><span className="flex-1">{r.name}</span><div className="w-40"><div className="h-2 rounded bg-paper"><div className="h-2 rounded bg-brand" style={{ width: `${r.value}%` }} /></div></div><span className="tabular w-8 text-right">{r.value}</span></li>)}
                  {((tab === "rising" && !data.related.rising.length) || (tab === "top" && !data.related.top.length) || (tab === "regions" && !data.regions.length)) && <li className="py-3 text-muted text-sm">ამ სიტყვებზე მონაცემი არ არის (ძალიან დაბალი მოცულობა ან Google-მა არ დააბრუნა).</li>}
                </ul>
              </Section>
            </>
          )}
        </div>

        {panel ? (
          <aside className="card p-5 lg:sticky lg:top-24" aria-label="ძიების ტერმინების შემოთავაზება">
            <div className="flex items-center gap-2">
              <span aria-hidden className="text-brand text-xl">💡</span>
              <h2 className="font-semibold flex-1">ძიების ტერმინების შემოთავაზება</h2>
              <button onClick={() => setPanel(false)} aria-label="დახურვა" className="w-8 h-8 rounded-full hover:bg-paper">✕</button>
            </div>
            <label htmlFor="area" className="block text-sm mt-5 mb-2">რა გაინტერესებს?</label>
            <textarea id="area" rows={4} value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="მაგ: ice age animals"
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); find(); } }}
              className="input !rounded-2xl w-full resize-none" />
            <button onClick={find} disabled={ideas.loading || !topic.trim()} className="btn-primary mt-3">{ideas.loading ? "ვეძებ…" : "ტერმინების პოვნა"}</button>
            {ideas.error && <div className="mt-4"><ErrorBox message={ideas.error} /></div>}
            {ideas.data && !ideas.loading && (
              <div className="mt-5 space-y-5">
                <Block title="ახლა მზარდი" items={ideas.data.rising.map((r) => ({ t: r.q, n: r.label }))} onPick={add} empty={ideas.data.trendsAvailable ? "მზარდი მოთხოვნა ვერ ვიპოვე." : "Google Trends-მა ახლა არ დააბრუნა მზარდი მოთხოვნები, სცადე მოგვიანებით."} />
                <Block title="YouTube-ის შემოთავაზებები" items={ideas.data.suggestions.map((t) => ({ t }))} onPick={add} />
                {ideas.data.matches.length > 0 && <Block title="ახლა ტრენდშია და ემთხვევა" items={ideas.data.matches.map((m) => ({ t: m.title, n: m.traffic }))} onPick={add} />}
              </div>
            )}
            {!ideas.data && !ideas.loading && ideas.data === null && <p className="text-xs text-muted mt-4">შედეგები ცოცხალი მონაცემებიდანაა (Google Trends + YouTube ავტოშევსება), არა გამოგონილი ხელოვნური ინტელექტიდან. დაკლიკე ტერმინს, რომ შედარებაში დაემატოს.</p>}
            {ideas.data && ideas.data.trendingNow.length > 0 && !ideas.loading && (
              <div className="mt-5 pt-4 border-t border-line"><Block title="ახლა ტრენდშია (Google)" items={ideas.data.trendingNow.map((m) => ({ t: m.title, n: m.traffic }))} onPick={(t) => { setTopic(t); ideas.run(`/api/gtrends/ideas?q=${encodeURIComponent(t)}&geo=${geo}`); }} /></div>
            )}
          </aside>
        ) : (
          <button onClick={() => setPanel(true)} className="chip fixed bottom-5 right-5 shadow-lg">💡 ტერმინების შემოთავაზება</button>
        )}
      </div>
    </>
  );
}

function Block({ title, items, onPick, empty }: { title: string; items: { t: string; n?: string }[]; onPick: (t: string) => void; empty?: string }) {
  return (
    <div>
      <h3 className="text-sm font-semibold text-muted mb-2">{title}</h3>
      {!items.length ? (empty ? <p className="text-sm text-muted">{empty}</p> : null) : (
        <ul className="flex flex-wrap gap-2">
          {items.slice(0, 12).map((i) => <li key={i.t}><button onClick={() => onPick(i.t)} className="chip hover:border-brand text-left">{i.t}{i.n && <span className="ml-1.5 text-xs text-muted">{i.n}</span>}</button></li>)}
        </ul>
      )}
    </div>
  );
}
