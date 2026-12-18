"use client";
import { useMemo, useState } from "react";
import { checkTitle, titleIdeas } from "@/lib/analysis";
import { CheckRow, CopyButton, PageHead, SearchForm, Section, useOnLoad, syncUrl } from "../ui";

const FORMULAS = ["ცნობისმოყვარეობის ბზარი", "რიცხვი / კონკრეტიკა", "კონტრასტი"] as const;

export default function Titles() {
  const [q, setQ] = useState("");
  const [kw, setKw] = useState("");
  const [title, setTitle] = useState("");
  const [n, setN] = useState(5);
  const [sugg, setSugg] = useState<string[]>([]);
  const [hook, setHook] = useState(["", "", ""]);
  const go = async (k: string) => {
    setKw(k); setQ(k); syncUrl({ q: k });
    try { const r = await fetch(`/api/suggest?q=${encodeURIComponent(k)}`); const j = await r.json(); setSugg(j.suggestions ?? []); } catch { setSugg([]); }
  };
  useOnLoad((p) => { const t = p.get("t"); if (t) setTitle(t); const k = p.get("q"); if (k) go(k); });

  const ideas = useMemo(() => (kw ? titleIdeas(kw, n) : []), [kw, n]);
  const checks = useMemo(() => (title ? checkTitle(title, kw || undefined) : []), [title, kw]);
  const mobileCut = title.length > 60 ? title.slice(0, 57) + "…" : title;

  return (
    <>
      <PageHead kicker="შეფუთვა · გაკვეთილი 6.6" title="სათაურების ლაბორატორია">
        სამი ფორმულა: ბზარი აჩენს კითხვას, რიცხვი და კონკრეტიკა ხდის მას სარწმუნოს, დაპირება და შესრულება კი წყვეტს, დარჩება თუ არა მაყურებელი.
        <SearchForm placeholder="ვიდეოს თემა ან საძიებო ფრაზა" value={q} onChange={setQ} onSubmit={go} button="იდეები" />
      </PageHead>
      <div className="mx-auto max-w-7xl px-4 sm:px-6 mt-8 grid gap-6">
        <Section title="შენი სათაურის შემოწმება">
          <input className="input text-lg" placeholder="ჩაწერე ან ჩასვი სათაური…" value={title} onChange={(e) => setTitle(e.target.value)} aria-label="სათაური" />
          {title && (
            <div className="mt-5 grid lg:grid-cols-2 gap-6">
              <div>
                <p className="text-sm text-muted mb-2">ასე გამოჩნდება მობილურზე (~60 სიმბოლო):</p>
                <div className="rounded-xl border border-line p-3 flex gap-3 bg-paper">
                  <div className="w-32 aspect-video rounded-lg bg-gradient-to-br from-brand to-brand-deep shrink-0" />
                  <p className="font-semibold leading-snug line-clamp-2">{mobileCut}</p>
                </div>
                <p className="text-sm text-muted mt-3 leading-relaxed">ერთი რიცხვი, ერთი ბზარი, ერთი დაპირება. სამი ფორმულა სამი ფენაა და არა სამი სამკაული.</p>
              </div>
              <ul>{checks.map((c) => <CheckRow key={c.label} ok={c.ok} label={c.label} detail={c.detail} />)}</ul>
            </div>
          )}
        </Section>

        {kw && (
          <>
            {sugg.length > 0 && (
              <Section title="ასე ეძებენ YouTube-ზე">
                <div className="flex flex-wrap gap-2">{sugg.map((s) => <button key={s} className="chip hover:border-brand hover:text-brand-deep" onClick={() => go(s)}>{s}</button>)}</div>
                <p className="text-sm text-muted mt-3">თუ ვიდეოს „ეძებენ“, საძიებო ფრაზა სათაურის დასაწყისში დატოვე, ბზარი კი მის შემდეგ მოდის.</p>
              </Section>
            )}
            <div className="flex items-center gap-3">
              <label className="text-muted" htmlFor="num">რიცხვი სათაურებისთვის:</label>
              <input id="num" type="number" min={2} max={20} value={n} onChange={(e) => setN(Math.max(2, Math.min(20, +e.target.value || 5)))} className="input !w-24 !min-h-[44px]" />
              <span className="text-sm text-muted">რიცხვი ნამდვილი უნდა იყოს: რამდენიც ვიდეოშია.</span>
            </div>
            <div className="grid lg:grid-cols-3 gap-6">
              {FORMULAS.map((f) => (
                <Section key={f} title={f}>
                  <ul className="grid gap-3">
                    {ideas.filter((i) => i.formula === f).map((i) => (
                      <li key={i.text} className="rounded-xl border border-line p-3 hover:border-brand transition-colors">
                        <p className="text-xs font-semibold text-brand-deep uppercase tracking-wide">{i.template}</p>
                        <p className="font-semibold mt-1 leading-snug">{i.text}</p>
                        <p className="text-sm text-muted mt-1">{i.note}</p>
                        <div className="mt-2 flex gap-2">
                          <button className="chip hover:border-brand" onClick={() => setTitle(i.text)}>შემოწმება</button>
                          <CopyButton text={i.text} />
                        </div>
                      </li>
                    ))}
                  </ul>
                </Section>
              ))}
            </div>
          </>
        )}

        <Section title="პირველი 15 წამი — სამი წინადადება">
          <div className="grid md:grid-cols-3 gap-4">
            {[["1. დაპირების გამეორება", "მაყურებელი ხვდება, რომ სწორ ვიდეოზე მოხვდა"], ["2. მტკიცებულება ან ფსონი", "რატომ უნდა დაგიჯეროს"], ["3. ღია მარყუჟი", "რას ნახავს ბოლომდე, თუ დარჩება"]].map(([t, d], i) => (
              <label key={t} className="grid gap-2">
                <span className="font-semibold">{t}</span>
                <span className="text-sm text-muted">{d}</span>
                <textarea className="input min-h-[96px]" value={hook[i]} onChange={(e) => setHook(hook.map((h, j) => (j === i ? e.target.value : h)))} />
              </label>
            ))}
          </div>
          <div className="mt-4 flex items-center gap-3 flex-wrap">
            <CopyButton text={hook.filter(Boolean).join(" ")} label="hook-ის კოპირება" />
            <span className="text-sm text-muted">მისალმება და „გამოიწერეთ“ ამ სამ წინადადებაში არ შედის. სათაური პირდება, პირველი 15 წამი ასრულებს.</span>
          </div>
        </Section>
      </div>
    </>
  );
}
