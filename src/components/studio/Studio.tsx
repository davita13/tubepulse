"use client";
import { useState, type FormEvent } from "react";
import type { Card, StudioData } from "@/lib/studio/types";
import { MAX, STATUS, missing, statusOf } from "@/lib/studio/types";
import Icon from "../Icon";
import { ErrorBox, Loading, PageHead, Section, Tabs, syncUrl, useOnLoad } from "../ui";
import Calendar from "./Calendar";
import CardEditor from "./CardEditor";
import PromptLibrary from "./PromptLibrary";
import { ApiError, api, errorText, when } from "./api";

const CONNECT = "/api/auth/login?studio=1";
type Tab = "cards" | "calendar" | "prompts";
const TABS: Tab[] = ["cards", "calendar", "prompts"];

export function StatusChip({ card }: { card: Card }) {
  const s = STATUS[statusOf(card)];
  return <span className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${s.cls}`}>{s.label}</span>;
}

function CardRow({ card, onOpen }: { card: Card; onOpen: () => void }) {
  const thumb = card.thumbs[card.chosen] ?? card.thumbs.find(Boolean);
  const gaps = missing(card);
  return (
    <li>
      <button type="button" onClick={onOpen} className="card w-full text-left p-3 sm:p-4 flex gap-4 hover:border-brand transition-colors">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {thumb ? <img src={thumb.url} alt="" className="w-28 sm:w-44 aspect-video rounded-xl object-cover shrink-0 self-start" />
          : <span className="w-28 sm:w-44 aspect-video rounded-xl bg-paper border border-line grid place-items-center text-muted shrink-0 self-start"><Icon name="image" /></span>}
        <span className="min-w-0 grid gap-1.5 content-start">
          <span className="font-semibold leading-snug break-words">{card.titles[card.chosen] || card.topic}</span>
          <span className="flex flex-wrap items-center gap-2 text-sm text-muted">
            <StatusChip card={card} />
            {(card.publishedAt ?? card.publishAt) && <span>{when((card.publishedAt ?? card.publishAt)!)}</span>}
          </span>
          {!card.videoId && gaps.length > 0 && <span className="text-sm text-muted">აკლია: {gaps.join(", ")}</span>}
        </span>
      </button>
    </li>
  );
}

export default function Studio() {
  const [data, setData] = useState<StudioData | null>(null);
  const [locked, setLocked] = useState<ApiError | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("cards");
  const [open, setOpen] = useState<string | null>(null);
  const [topic, setTopic] = useState("");
  const [busy, setBusy] = useState(false);

  useOnLoad((p) => {
    setError(p.get("error"));
    setOpen(p.get("card"));
    const t = TABS.find((x) => x === p.get("tab"));
    if (t) setTab(t);
    api<StudioData>("GET", "").then(setData, (e) => (e instanceof ApiError && (e.status === 401 || e.status === 403) ? setLocked(e) : setError(errorText(e))));
  });

  const show = (id: string | null) => { setOpen(id); syncUrl({ card: id ?? "", error: "" }); window.scrollTo({ top: 0 }); };
  const go = (t: Tab) => { setTab(t); syncUrl({ tab: t === "cards" ? "" : t }); };
  const replace = (card: Card) => setData((d) => d && { ...d, cards: d.cards.map((c) => (c.id === card.id ? card : c)) });

  const create = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      const { card } = await api<{ card: Card }>("POST", "/cards", { topic });
      setData((d) => d && { ...d, cards: [card, ...d.cards] });
      setTopic("");
      show(card.id);
    } catch (err) { setError(errorText(err)); } finally { setBusy(false); }
  };

  const current = data?.cards.find((c) => c.id === open);

  return (
    <>
      <PageHead kicker="ატვირთვა" title="ვიდეოს სტუდია">
        ერთ ბარათზე 3 სათაური, 3 თამბნეილი, აღწერა, keyword-ები და თარიღი. შეავსე აქ ან სთხოვე Claude-ს.
      </PageHead>
      <div className="mx-auto max-w-7xl px-4 sm:px-6 mt-8 grid gap-6 [&>*]:min-w-0">
        {error && <ErrorBox message={error} />}
        {locked && (
          <div className="card p-5 flex flex-wrap items-center gap-4 !bg-brand-soft">
            <p className="mr-auto">{locked.message}</p>
            <a href={CONNECT} className="btn-primary">Google-ით შესვლა</a>
          </div>
        )}
        {!data && !locked && !error && <Loading />}
        {data && !data.ready && (
          <Section title="ჯერ საცავი მიაერთე">
            <p className="leading-relaxed max-w-3xl">Vercel-ში გახსენი Storage → Create → Blob, აირჩიე <b>Private</b> და მიაერთე ამ პროექტს პრეფიქსით <b>STUDIO</b>. მერე გააკეთე Redeploy. აქ შეინახება ბარათები და პრომპტები.</p>
          </Section>
        )}
        {data?.ready && (current ? (
          <CardEditor key={current.id} card={current} channels={data.channels} connectUrl={CONNECT} onChange={replace} onClose={() => show(null)}
            onDelete={() => { setData({ ...data, cards: data.cards.filter((c) => c.id !== current.id) }); show(null); }} />
        ) : (
          <>
            <section className="card p-4 sm:p-5 flex flex-wrap items-center gap-3" aria-label="დაკავშირებული არხები">
              {data.channels.map((c) => (
                <span key={c.id} className="chip">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {c.thumbnail && <img src={c.thumbnail} alt="" className="w-5 h-5 rounded-full" />}{c.title}
                </span>
              ))}
              {!data.channels.length && <p className="text-muted">ატვირთვისთვის ჯერ YouTube არხი დააკავშირე.</p>}
              <a href={CONNECT} className={data.channels.length ? "chip hover:border-brand ml-auto" : "btn-primary ml-auto"}>{data.channels.length ? "სხვა არხი ან თავიდან დაკავშირება" : "არხის დაკავშირება"}</a>
            </section>
            <Tabs<Tab> value={tab} onChange={go} tabs={[{ id: "cards", label: "ბარათები", count: data.cards.length }, { id: "calendar", label: "კალენდარი" }, { id: "prompts", label: "პრომპტები" }]} />
            {tab === "cards" && (
              <>
                <form onSubmit={create} className="flex flex-col sm:flex-row gap-3 max-w-3xl">
                  <input className="input flex-1" required maxLength={MAX.topic} value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="რაზეა ახალი ვიდეო?" aria-label="ახალი ვიდეოს თემა" />
                  <button className="btn-primary" disabled={busy}>{busy ? "იქმნება…" : "ახალი ბარათი"}</button>
                </form>
                {data.cards.length ? <ul className="grid lg:grid-cols-2 gap-4">{data.cards.map((c) => <CardRow key={c.id} card={c} onOpen={() => show(c.id)} />)}</ul>
                  : <p className="text-muted">ბარათი ჯერ არ არის. შექმენი აქ ან Claude-ს მისწერე: „გაამზადე ახალი ვიდეოს ბარათი“ და მიეცი სკრიპტი.</p>}
              </>
            )}
            {tab === "calendar" && <Calendar cards={data.cards} onOpen={show} />}
            {tab === "prompts" && <PromptLibrary prompts={data.prompts} onChange={(prompts) => setData({ ...data, prompts })} />}
          </>
        ))}
      </div>
    </>
  );
}
