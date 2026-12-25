"use client";
import { useState } from "react";
import { STATUS, statusOf, type Card, type Status } from "@/lib/studio/types";
import { StatusChip } from "./Studio";
import { MONTHS, dayKey, when } from "./api";

const DAYS = ["ორშ", "სამ", "ოთხ", "ხუთ", "პარ", "შაბ", "კვი"];
const LEGEND: Status[] = ["draft", "ready", "scheduled", "published"];
const dateOf = (c: Card) => c.publishedAt ?? c.publishAt;
const name = (c: Card) => c.titles[c.chosen] || c.topic;

export default function Calendar({ cards, onOpen }: { cards: Card[]; onOpen: (id: string) => void }) {
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const y = month.getFullYear(), m = month.getMonth();
  const lead = (month.getDay() + 6) % 7; // weeks start on Monday
  const days = new Date(y, m + 1, 0).getDate();
  const cells = Array.from({ length: Math.ceil((lead + days) / 7) * 7 }, (_, i) => (i < lead || i >= lead + days ? null : new Date(y, m, i - lead + 1)));
  const byDay = new Map<string, Card[]>();
  for (const c of cards) {
    const at = dateOf(c);
    if (at) byDay.set(dayKey(new Date(at)), [...(byDay.get(dayKey(new Date(at))) ?? []), c]);
  }
  for (const list of byDay.values()) list.sort((a, b) => dateOf(a)!.localeCompare(dateOf(b)!));
  const inMonth = cells.flatMap((d) => (d && byDay.get(dayKey(d))) || []);
  const undated = cards.filter((c) => !dateOf(c));
  const today = dayKey(new Date());
  const move = (n: number) => setMonth(new Date(y, m + n, 1));

  return (
    <div className="grid gap-6">
      <section className="card p-4 sm:p-6">
        <div className="flex flex-wrap items-center gap-3 mb-4">
          <h2 className="font-caps text-xl mr-auto">{MONTHS[m]} {y}</h2>
          <button type="button" className="chip min-h-[44px] hover:border-brand" onClick={() => move(-1)}>წინა თვე</button>
          <button type="button" className="chip min-h-[44px] hover:border-brand" onClick={() => move(1)}>შემდეგი თვე</button>
        </div>
        <ul className="flex flex-wrap gap-2 mb-4">{LEGEND.map((s) => <li key={s} className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS[s].cls}`}>{STATUS[s].label}</li>)}</ul>

        <div className="hidden md:grid grid-cols-7 gap-px bg-line border border-line rounded-xl overflow-hidden">
          {DAYS.map((d) => <div key={d} className="bg-paper text-center text-sm font-semibold text-muted py-2">{d}</div>)}
          {cells.map((d, i) => (
            <div key={i} className={`min-h-[110px] min-w-0 p-1.5 grid gap-1 content-start ${d ? "bg-white" : "bg-paper"}`}>
              {d && <span className={`text-sm tabular ${dayKey(d) === today ? "font-bold text-brand-deep" : "text-muted"}`}>{d.getDate()}</span>}
              {d && (byDay.get(dayKey(d)) ?? []).map((c) => (
                <button key={c.id} type="button" onClick={() => onOpen(c.id)} title={`${name(c)} · ${STATUS[statusOf(c)].label}`}
                  className={`min-w-0 text-left rounded-lg border px-2 py-1 text-xs leading-snug hover:border-brand ${STATUS[statusOf(c)].cls}`}>
                  <span className="font-semibold tabular">{when(dateOf(c)!).split(", ")[1]}</span> <span className="line-clamp-2 break-words">{name(c)}</span>
                </button>
              ))}
            </div>
          ))}
        </div>
        <div className="md:hidden">{inMonth.length ? <List cards={inMonth} onOpen={onOpen} /> : <p className="text-muted">ამ თვეში ვიდეო არ არის დაგეგმილი.</p>}</div>
      </section>
      {undated.length > 0 && (
        <section className="card p-4 sm:p-6">
          <h2 className="font-caps text-xl mb-4">თარიღის გარეშე</h2>
          <List cards={undated} onOpen={onOpen} />
        </section>
      )}
    </div>
  );
}

function List({ cards, onOpen }: { cards: Card[]; onOpen: (id: string) => void }) {
  return (
    <ul className="grid gap-2">
      {cards.map((c) => (
        <li key={c.id}>
          <button type="button" onClick={() => onOpen(c.id)} className="w-full text-left rounded-xl border border-line px-4 py-3 flex flex-wrap items-center gap-x-3 gap-y-1 hover:border-brand">
            {dateOf(c) && <span className="text-sm text-muted tabular">{when(dateOf(c)!)}</span>}
            <span className="font-medium min-w-0 break-words mr-auto">{name(c)}</span>
            <StatusChip card={c} />
          </button>
        </li>
      ))}
    </ul>
  );
}
