"use client";
import { useState } from "react";
import type { Card } from "@/lib/studio/types";
import Icon from "../Icon";
import { CopyButton, Section } from "../ui";

/** Fetched first, because a plain link to another site opens the image instead of saving it under this name. */
async function saveImage(url: string, name: string) {
  const res = await fetch(`${url}?download=1`);
  if (!res.ok) throw new Error();
  const href = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = href; a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(href), 10_000);
}

/** YouTube has no API for its A/B tests, so this puts everything the test needs in one place. */
export default function AbTest({ card }: { card: Card }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const options = card.titles.map((title, i) => ({ title, thumb: card.thumbs[i], n: i + 1 }));
  const download = async () => {
    setBusy(true); setError(false);
    try {
      for (const { thumb, n } of options) if (thumb) await saveImage(thumb.url, `thumbnail-${n}.jpg`);
    } catch { setError(true); } finally { setBusy(false); }
  };
  return (
    <Section title="A/B ტესტი YouTube-ზე">
      <p className="text-muted max-w-3xl">YouTube სხვა პროგრამებს A/B ტესტის ჩართვის უფლებას არ აძლევს, ამიტომ ბოლო ნაბიჯი კომპიუტერიდან, YouTube Studio-ში კეთდება. დახურულ ვიდეოზე ტესტი არ ირთვება.</p>
      <ol className="mt-4 grid gap-2 list-decimal pl-5 max-w-3xl">
        <li>ჩამოტვირთე სამივე თამბნეილი.</li>
        <li>გახსენი ვიდეო YouTube Studio-ში და სათაურთან ან თამბნეილთან დააჭირე „A/B Testing“-ს.</li>
        <li>აირჩიე „Title and thumbnail“, ჩასვი სამივე წყვილი და დააჭირე „Done“-ს.</li>
      </ol>
      <div className="mt-4 flex flex-wrap gap-3">
        <button type="button" className="btn-primary" disabled={busy} onClick={download}>{busy ? "იტვირთება…" : "სამივე თამბნეილის ჩამოტვირთვა"}</button>
        <a className="chip min-h-[44px] hover:border-brand" target="_blank" rel="noreferrer" href={`https://studio.youtube.com/video/${card.videoId}/edit`}>YouTube Studio-ში გახსნა<Icon name="arrow" className="w-4 h-4" /></a>
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-bad">სურათი ვერ ჩამოიტვირთა. სცადე თავიდან.</p>}
      <ul className="mt-5 grid gap-3">
        {options.map(({ title, thumb, n }) => (
          <li key={n} className="flex flex-wrap items-center gap-3 rounded-xl border border-line p-3">
            <span className="font-bold tabular">{n}</span>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {thumb && <img src={thumb.url} alt={`თამბნეილი ${n}`} className="w-28 aspect-video rounded-lg object-cover" />}
            <span className="font-semibold min-w-0 flex-1 basis-48 break-words">{title}</span>
            {title && <CopyButton text={title} label="სათაურის კოპირება" />}
          </li>
        ))}
      </ul>
      <p className="mt-4 text-sm text-muted">სანამ ტესტი მიდის, სათაური და თამბნეილი აქ არ შეცვალო და YouTube-ზე თავიდან არ გაგზავნო: ცვლილება ტესტს აჩერებს.</p>
    </Section>
  );
}
