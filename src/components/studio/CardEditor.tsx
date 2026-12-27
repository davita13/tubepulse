"use client";
import { useEffect, useRef, useState } from "react";
import { CATEGORIES } from "@/lib/options";
import { MAX, byteLength, missing, statusOf, tagChars, type Card, type ChannelInfo, type Patch } from "@/lib/studio/types";
import Icon from "../Icon";
import { H, W, paint } from "../thumb-canvas";
import { ErrorBox, Section } from "../ui";
import AbTest from "./AbTest";
import { StatusChip } from "./Studio";
import { api, errorText, toLocalInput, when, type Changed } from "./api";
import { uploadVideo } from "./upload";

/** The text fields as they are typed; saved together. */
const draftOf = (c: Card) => ({
  topic: c.topic, script: c.script, titles: c.titles, description: c.description, keywords: c.keywords.join(", "),
  category: c.category, madeForKids: c.madeForKids, syntheticMedia: c.syntheticMedia, channelId: c.channelId ?? "", publishAt: toLocalInput(c.publishAt),
});
type Draft = ReturnType<typeof draftOf>;

function toPatch(d: Draft, saved: Draft): Patch {
  const keywords = [...new Set(d.keywords.split(/[,\n]/).map((k) => k.trim()).filter(Boolean))];
  const all = { ...d, keywords, channelId: d.channelId || null, publishAt: d.publishAt ? new Date(d.publishAt).toISOString() : null };
  // Only what was edited here, so that changes Claude made meanwhile are not overwritten.
  return Object.fromEntries(Object.entries(all).filter(([k]) => JSON.stringify(d[k as keyof Draft]) !== JSON.stringify(saved[k as keyof Draft])));
}

function Count({ now, max, unit }: { now: number; max: number; unit: string }) {
  return <span className={`text-sm tabular ${now > max ? "text-bad font-semibold" : "text-muted"}`}>{now} / {max} {unit}</span>;
}

function CaptionEditor({ base, initial, onSave, onCancel }: { base: string; initial: string; onSave: (text: string) => Promise<void>; onCancel: () => void }) {
  const [text, setText] = useState(initial);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = new Image();
    el.crossOrigin = "anonymous"; // otherwise the browser won't let the finished picture be read back
    el.onload = () => setImg(el);
    el.onerror = () => setError("სურათი ვერ ჩაიტვირთა.");
    el.src = `${base}?caption=1`; // a separate address, because the page has already cached this image without permission to read it
    return () => { el.onload = el.onerror = null; };
  }, [base]);
  useEffect(() => {
    if (!img) return;
    let live = true;
    const draw = () => { if (live && ref.current) paint(ref.current, img, text); };
    document.fonts.load('100px "DG Caps"', text || "ა").then(draw, draw);
    return () => { live = false; };
  }, [img, text]);
  const save = async () => {
    setSaving(true);
    try { await onSave(text.trim()); } catch (e) { setError(errorText(e)); } finally { setSaving(false); }
  };
  return (
    <div className="p-4 grid gap-3 border-t border-line">
      <canvas ref={ref} width={W} height={H} role="img" aria-label="თამბნეილი წარწერით" className="w-full h-auto rounded-lg bg-paper" />
      <label className="grid gap-1.5 text-sm text-muted">წარწერა
        <input className="input !min-h-[44px] !py-2 text-ink" maxLength={MAX.caption} value={text} onChange={(e) => setText(e.target.value)} placeholder="2-4 სიტყვა" />
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-primary !min-h-[44px] !py-2 !px-4 text-[15px]" disabled={!img || saving} onClick={save}>{saving ? "ინახება…" : text.trim() ? "წარწერის შენახვა" : "წარწერის გარეშე შენახვა"}</button>
        <button type="button" className="chip" onClick={onCancel}>გაუქმება</button>
      </div>
      {error && <p role="alert" className="text-sm text-bad">{error}</p>}
    </div>
  );
}

/** Phone photos can be larger than the server accepts, so the picture is cut to size first. */
async function fitImage(file: File): Promise<Blob> {
  const img = await createImageBitmap(file).catch(() => { throw new Error("ეს ფაილი სურათი არ არის."); });
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const s = Math.max(W / img.width, H / img.height);
  c.getContext("2d")!.drawImage(img, (W - img.width * s) / 2, (H - img.height * s) / 2, img.width * s, img.height * s);
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("სურათი ვერ დამუშავდა."))), "image/jpeg", 0.92));
}

export default function CardEditor({ card, channels, connectUrl, onChange, onClose, onDelete }: {
  card: Card; channels: ChannelInfo[]; connectUrl: string; onChange: (c: Card) => void; onClose: () => void; onDelete: () => void;
}) {
  const [saved, setSaved] = useState(() => draftOf(card));
  const [d, setD] = useState(saved);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [caption, setCaption] = useState<number | null>(null);
  const [drawing, setDrawing] = useState<number[]>([]);
  const [progress, setProgress] = useState<number | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const patch = toPatch(d, saved);
  const dirty = Object.keys(patch).length > 0;
  const tags = d.keywords.split(/[,\n]/).map((k) => k.trim()).filter(Boolean);
  const gaps = missing(card);
  const live = !!card.videoId;
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => { setD((x) => ({ ...x, [k]: v })); setNote(""); };

  /** Leaving or closing the page would lose unsaved text or stop the upload. */
  const guard = dirty || progress !== null;
  useEffect(() => {
    if (!guard) return;
    const stop = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", stop);
    return () => window.removeEventListener("beforeunload", stop);
  }, [guard]);

  const run = async (what: string, job: () => Promise<Changed | void>, done = "") => {
    setBusy(what); setError(null); setWarnings([]); setNote("");
    try {
      const r = await job();
      if (r) { onChange(r.card); setWarnings(r.warnings ?? []); }
      setNote(what === "sync" && r?.warnings?.length ? "" : done);
      return true;
    } catch (e) { setError(errorText(e)); return false; } finally { setBusy(null); }
  };
  const path = `/cards/${card.id}`;
  const save = async (): Promise<Changed | void> => {
    if (!dirty) return;
    const r = await api<Changed>("PATCH", path, patch);
    // Keeps what was typed while saving.
    const next = draftOf(r.card);
    setD((now) => Object.fromEntries(Object.entries(now).map(([k, v]) => [k, JSON.stringify(v) === JSON.stringify(d[k as keyof Draft]) ? next[k as keyof Draft] : v])) as Draft);
    setSaved(next);
    return r;
  };
  const choose = (i: number) => run("choose", () => api<Changed>("PATCH", path, { chosen: i }));
  const draw = async (which?: number[]) => {
    setDrawing(which ?? d.titles.flatMap((t, i) => (t.trim() && !card.thumbs[i] ? [i] : [])));
    await run("draw", async () => {
      const r = await save();
      if (r) onChange(r.card);
      return api<Changed>("POST", `${path}/thumbnails`, { which });
    });
    setDrawing([]);
  };
  const putImage = (i: number, image: Blob) => api<Changed>("PUT", `${path}/thumbnails?i=${i}`, image);
  const putCaption = (i: number, text: string) => api<Changed>("PATCH", path, { captions: d.titles.map((_, j) => (j === i ? text : card.captions?.[j] ?? "")) });
  const upload = async (file: File) => {
    setProgress(0);
    await run("upload", () => uploadVideo(card, file, setProgress), "ვიდეო YouTube-ზეა.");
    setProgress(null);
  };

  /** The card keeps everything except the deleted video and a date that has passed. */
  const release = () => run("release", async () => {
    const r = await api<Changed>("DELETE", `${path}/video`);
    const publishAt = toLocalInput(r.card.publishAt);
    setD((x) => ({ ...x, publishAt })); setSaved((x) => ({ ...x, publishAt }));
    return r;
  }, "ბარათი მზადაა. აირჩიე ვიდეოს ფაილი.");

  const missingImages = d.titles.filter((t, i) => t.trim() && !card.thumbs[i]).length;

  return (
    <div className="grid gap-6 [&>*]:min-w-0">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="chip min-h-[44px] hover:border-brand" disabled={progress !== null}
          onClick={() => { if (!dirty) onClose(); else run("save", save).then((ok) => { if (ok) onClose(); }); }}>
          <Icon name="arrow" className="w-4 h-4 rotate-180" />{dirty ? "შენახვა და ყველა ბარათი" : "ყველა ბარათი"}
        </button>
        <StatusChip card={card} />
        {card.publishedAt ? <span className="text-muted">{when(card.publishedAt)}</span> : card.publishAt && <span className="text-muted">{when(card.publishAt)}</span>}
        {live && <a className="ml-auto underline underline-offset-4 text-brand-deep font-semibold" target="_blank" rel="noreferrer" href={`https://studio.youtube.com/video/${card.videoId}/edit`}>YouTube Studio-ში გახსნა</a>}
      </div>

      {live && <AbTest card={card} />}

      <Section title="ვიდეო">
        <div className="grid lg:grid-cols-2 gap-5">
          <label className="grid gap-2 content-start"><span className="font-semibold">სამუშაო სახელი</span>
            <input className="input" maxLength={MAX.topic} value={d.topic} onChange={(e) => set("topic", e.target.value)} />
          </label>
          <label className="grid gap-2"><span className="font-semibold">რა ხდება ვიდეოში</span>
            <textarea className="input min-h-[110px]" maxLength={MAX.script} value={d.script} onChange={(e) => set("script", e.target.value)} placeholder="2-3 წინადადება. ამის მიხედვით იხატება თამბნეილები" />
          </label>
        </div>
      </Section>

      <Section title="3 სათაური და 3 თამბნეილი">
        <p className="text-muted mb-4">YouTube-ზე არჩეული წყვილი აიტვირთება. დანარჩენ ორს YouTube Studio-ს A/B ტესტში დაამატებ: ატვირთვის შემდეგ აქ გამოჩნდება, როგორ.</p>
        <ul className="grid md:grid-cols-3 gap-5">
          {d.titles.map((t, i) => {
            const thumb = card.thumbs[i];
            const busyHere = drawing.includes(i);
            return (
              <li key={i} className={`rounded-[18px] border-2 overflow-hidden flex flex-col min-w-0 ${card.chosen === i ? "border-brand" : "border-line"}`}>
                {busyHere ? <div className="aspect-video skeleton !rounded-none" aria-busy />
                  // eslint-disable-next-line @next/next/no-img-element
                  : thumb ? <img src={thumb.url} alt={`თამბნეილი ${i + 1}`} className="aspect-video w-full object-cover" />
                  : <div className="aspect-video bg-paper grid place-items-center text-muted"><Icon name="image" className="w-7 h-7" /></div>}
                <div className="p-4 grid gap-3 content-start">
                  <label className="flex items-center gap-2 font-semibold min-h-[32px]">
                    <input type="radio" name="chosen" className="w-5 h-5 accent-[#f15b12]" checked={card.chosen === i} disabled={!!busy} onChange={() => choose(i)} />
                    {card.chosen === i ? "აიტვირთება" : "არჩევა"}
                  </label>
                  <label className="grid gap-1.5"><span className="flex justify-between gap-2"><span className="font-semibold">სათაური {i + 1}</span><Count now={t.trim().length} max={MAX.title} unit="" /></span>
                    <textarea className="input !min-h-[88px]" maxLength={MAX.title} value={t} onChange={(e) => set("titles", d.titles.map((x, j) => (j === i ? e.target.value.replace(/\n/g, " ") : x)))} />
                  </label>
                  {thumb && t.trim() !== thumb.title && !busyHere && <p className="text-sm text-warn">თამბნეილი ძველ სათაურზეა დახატული.</p>}
                  <div className="flex flex-wrap gap-2">
                    {thumb && <button type="button" className="chip hover:border-brand" disabled={!!busy} onClick={() => setCaption(i)}>წარწერა</button>}
                    <label className={`chip cursor-pointer hover:border-brand focus-within:border-brand ${busy ? "opacity-60" : ""}`}>საკუთარი სურათი
                      <input type="file" accept="image/*" className="sr-only" disabled={!!busy} onChange={(e) => {
                        const f = e.target.files?.[0]; e.target.value = "";
                        if (f) run("image", async () => putImage(i, await fitImage(f)));
                      }} />
                    </label>
                    {thumb && t.trim() && <button type="button" className="chip hover:border-brand" disabled={!!busy} onClick={() => draw([i])}>თავიდან დახატვა (≈$0.05)</button>}
                  </div>
                </div>
                {caption === i && thumb && (
                  <CaptionEditor key={thumb.base} base={thumb.base} initial={card.captions?.[i] ?? ""} onCancel={() => setCaption(null)}
                    onSave={async (text) => { const r = await putCaption(i, text); onChange(r.card); setWarnings(r.warnings ?? []); setCaption(null); }} />
                )}
              </li>
            );
          })}
        </ul>
        {missingImages > 0 && (
          <button type="button" className="btn-primary mt-5" disabled={!!busy} onClick={() => draw()}>{busy === "draw" ? "იხატება, 1-3 წუთი…" : `${missingImages} თამბნეილის დახატვა (≈$${(missingImages * 0.05).toFixed(2)})`}</button>
        )}
      </Section>

      <Section title="აღწერა და keyword-ები">
        <div className="grid lg:grid-cols-[1.4fr_1fr] gap-5">
          <label className="grid gap-2"><span className="flex flex-wrap justify-between gap-2"><span className="font-semibold">SEO აღწერა</span><Count now={byteLength(d.description.trim())} max={MAX.descriptionBytes} unit="ბაიტი" /></span>
            <textarea className="input min-h-[280px] leading-relaxed" value={d.description} onChange={(e) => set("description", e.target.value)} />
            <span className="text-sm text-muted">ერთი ქართული ასო 3 ბაიტია, ანუ ეტევა დაახლოებით 1600 ასო.</span>
          </label>
          <div className="grid gap-5 content-start">
            <label className="grid gap-2"><span className="flex flex-wrap justify-between gap-2"><span className="font-semibold">keyword-ები, მძიმით</span><Count now={tagChars(tags)} max={MAX.tagChars} unit="სიმბოლო" /></span>
              <textarea className="input min-h-[140px]" value={d.keywords} onChange={(e) => set("keywords", e.target.value)} />
            </label>
            <label className="grid gap-2"><span className="font-semibold">კატეგორია</span>
              <select className="input" value={d.category} onChange={(e) => set("category", e.target.value)}>{CATEGORIES.filter(([id]) => id).map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select>
            </label>
          </div>
        </div>
      </Section>

      <Section title="არხი და თარიღი">
        <div className="grid md:grid-cols-2 gap-5">
          <div className="grid gap-2 content-start">
            <label className="grid gap-2"><span className="font-semibold">YouTube არხი</span>
              <select className="input" value={d.channelId} disabled={live || !!card.upload} onChange={(e) => set("channelId", e.target.value)}>
                <option value="">აირჩიე არხი</option>
                {channels.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
              </select>
            </label>
            {!channels.length && <a href={connectUrl} className="underline underline-offset-4 text-brand-deep font-semibold">არხის დაკავშირება</a>}
          </div>
          <label className="grid gap-2 content-start"><span className="font-semibold">გამოქვეყნების დრო</span>
            <input type="datetime-local" className="input" value={d.publishAt} disabled={!!card.publishedAt} onChange={(e) => set("publishAt", e.target.value)} />
            <span className="text-sm text-muted">ცარიელი თუ დარჩა, ვიდეო დახურული აიტვირთება.</span>
          </label>
          <label className="flex items-start gap-3"><input type="checkbox" className="w-5 h-5 mt-0.5 accent-[#f15b12]" checked={d.madeForKids} onChange={(e) => set("madeForKids", e.target.checked)} /><span>ვიდეო ბავშვებისთვისაა შექმნილი</span></label>
          <label className="flex items-start gap-3"><input type="checkbox" className="w-5 h-5 mt-0.5 accent-[#f15b12]" checked={d.syntheticMedia} onChange={(e) => set("syntheticMedia", e.target.checked)} /><span>ვიდეოში AI-ით შექმნილი ან შეცვლილი რეალისტური კადრებია</span></label>
        </div>
      </Section>

      <div className="sm:sticky bottom-0 z-10 py-3 bg-white/95 backdrop-blur border-t border-line grid gap-3">
        {error && <div className="-mt-3"><ErrorBox message={error} /></div>}
        {warnings.map((w) => <p key={w} role="alert" className="rounded-xl bg-amber-50 border border-amber-200 text-warn px-4 py-2">{w}</p>)}
        {progress !== null && (
          <div className="grid gap-2">
            <p className="font-semibold tabular">{progress < 1 ? `იტვირთება ${Math.floor(progress * 100)}%` : "YouTube ამუშავებს, ცოტაც მოიცადე"}</p>
            <progress className="w-full h-2 accent-[#f15b12]" value={progress} max={1} aria-label="ატვირთვის პროგრესი" />
            <p className="text-sm text-muted">გვერდი არ დახურო და ეკრანი არ ჩააქრო.</p>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn-primary" disabled={!dirty || !!busy} onClick={() => run("save", save, "შენახულია")}>{busy === "save" ? "ინახება…" : live ? "შენახვა და YouTube-ზე განახლება" : "შენახვა"}</button>
          {!live && progress === null && (
            <label className={`inline-flex items-center gap-2 px-5 min-h-[48px] rounded-xl border-2 font-semibold focus-within:outline-3 focus-within:outline-brand ${gaps.length || dirty || busy ? "border-line text-muted" : "border-ink cursor-pointer hover:bg-ink hover:text-white"}`}>
              ვიდეოს არჩევა და ატვირთვა
              <input type="file" accept="video/*" className="sr-only" disabled={gaps.length > 0 || dirty || !!busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) upload(f); }} />
            </label>
          )}
          {live && <button type="button" className="chip min-h-[44px] hover:border-brand" disabled={!!busy || dirty} onClick={() => run("sync", () => api<Changed>("POST", `${path}/finish`), "YouTube განახლდა")}>ყველაფრის თავიდან გაგზავნა YouTube-ზე</button>}
          {live && <button type="button" className="chip min-h-[44px] hover:border-brand" title="თუ ძველი ვიდეო YouTube-ზე წაშალე" disabled={!!busy || dirty} onClick={release}>{busy === "release" ? "მოწმდება…" : "ახალი ვიდეოს ატვირთვა"}</button>}
          {statusOf(card) === "uploading" && progress === null && (
            <button type="button" className="chip min-h-[44px] hover:border-brand" disabled={!!busy} onClick={() => run("check", async () => {
              const r = await api<(Changed & { done: true }) | { done: false; received: number; size: number }>("POST", `${path}/finish`);
              if (r.done) return r;
              throw new Error(`YouTube-ზე ფაილის ${Math.floor((r.received / r.size) * 100)}% არის მისული. თუ ატვირთვა შეწყდა, აირჩიე ფაილი თავიდან.`);
            }, "ვიდეო YouTube-ზეა.")}>ატვირთვის შემოწმება</button>
          )}
          <span role="status" className="text-good text-sm">{note}</span>
          <span className="ml-auto">
            {confirmDelete ? (
              <span className="flex flex-wrap items-center gap-2 text-sm">{live ? "ბარათი წაიშლება, ვიდეო YouTube-ზე დარჩება." : "ბარათი წაიშლება."}
                <button type="button" className="chip !text-bad !border-bad/40" disabled={!!busy} onClick={() => run("delete", async () => { await api("DELETE", path); onDelete(); })}>წაშლა</button>
                <button type="button" className="chip" onClick={() => setConfirmDelete(false)}>დატოვება</button>
              </span>
            ) : <button type="button" className="text-sm text-muted underline underline-offset-4 min-h-[44px]" disabled={!!busy} onClick={() => setConfirmDelete(true)}>ბარათის წაშლა</button>}
          </span>
        </div>
        {!live && gaps.length > 0 && <p className="text-sm text-muted">ატვირთვამდე აკლია: {gaps.join(", ")}</p>}
        {!live && !gaps.length && dirty && <p className="text-sm text-muted">ატვირთვამდე შეინახე ცვლილებები.</p>}
      </div>
    </div>
  );
}
