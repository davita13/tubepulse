"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { LIMITS, VARIANTS } from "@/lib/thumbnail-config";
import Icon from "../Icon";
import { CopyButton, ErrorBox, PageHead, Section, useOnLoad } from "../ui";

const W = 1280, H = 720;
const STORE = "tp_thumb_template";
const DEFAULT_TEMPLATE = `თემა: {title}
რა ხდება ვიდეოში: {script}
სტილი: რეალისტური ფოტო, ერთი მთავარი ობიექტი, ძლიერი ემოცია, კაშკაშა კონტრასტული ფერები, სუფთა ფონი.`;

type Shot = { prompt: string; img: HTMLImageElement | null; error: string | null };

async function post(url: string, body: unknown): Promise<Response> {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "შეცდომა. სცადეთ თავიდან.");
  return res;
}

async function drawShot(prompt: string): Promise<Shot> {
  try {
    const url = URL.createObjectURL(await (await post("/api/thumbnails/image", { prompt })).blob());
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return { prompt, img, error: null };
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch (e) {
    return { prompt, img: null, error: e instanceof Error ? e.message : "შეცდომა" };
  }
}

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number) {
  const lines: string[] = [];
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const joined = lines.length ? `${lines[lines.length - 1]} ${word}` : word;
    if (lines.length && ctx.measureText(joined).width <= max) lines[lines.length - 1] = joined;
    else lines.push(word);
  }
  return lines;
}

/** Fills 1280x720 with the image (cropping if the model returned another shape) and adds the caption on the left. */
function paint(canvas: HTMLCanvasElement, img: HTMLImageElement, caption: string) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const s = Math.max(W / img.naturalWidth, H / img.naturalHeight);
  const w = img.naturalWidth * s, h = img.naturalHeight * s;
  ctx.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
  if (!caption.trim()) return;
  const max = W * 0.56;
  let size = 140, lines: string[] = [];
  for (; size >= 44; size -= 4) {
    ctx.font = `${size}px "DG Caps", "DG Georgian", sans-serif`;
    lines = wrap(ctx, caption, max);
    if (lines.length * size * 1.12 <= H * 0.78 && lines.every((l) => ctx.measureText(l).width <= max)) break;
  }
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineWidth = size * 0.2;
  ctx.strokeStyle = "#121212";
  ctx.fillStyle = "#ffffff";
  const step = size * 1.12, top = H / 2 - ((lines.length - 1) * step) / 2;
  lines.forEach((l, i) => ctx.strokeText(l, 56, top + i * step));
  lines.forEach((l, i) => ctx.fillText(l, 56, top + i * step));
}

function ShotCard({ shot, index, caption, onRetry }: { shot: Shot | null; index: number; caption: string; onRetry: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const img = shot?.img ?? null;
  useEffect(() => {
    if (!img) return;
    let live = true;
    const draw = () => { if (live && ref.current) paint(ref.current, img, caption); };
    // The caption font has to be loaded before the canvas can use it.
    document.fonts.load('100px "DG Caps"', caption || "ა").then(draw, draw);
    return () => { live = false; };
  }, [img, caption]);

  const download = () => ref.current?.toBlob((blob) => {
    if (!blob) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `thumbnail-${index + 1}.jpg`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  }, "image/jpeg", 0.92);

  return (
    <li className="card overflow-hidden flex flex-col">
      {img ? <canvas ref={ref} width={W} height={H} role="img" aria-label={`თამბნეილის ვარიანტი ${index + 1}`} className="w-full h-auto block" />
        : shot ? <div role="alert" className="aspect-video grid place-items-center p-5 text-center text-bad bg-red-50">{shot.error}</div>
        : <div className="aspect-video skeleton !rounded-none" aria-busy />}
      <div className="p-4 flex flex-wrap items-center gap-2 mt-auto">
        <span className="font-semibold mr-auto">ვარიანტი {index + 1}</span>
        {img && <button type="button" className="btn-primary !min-h-[44px] !py-2 !px-4 text-[15px]" onClick={download}>ჩამოტვირთვა</button>}
        {shot?.error && <button type="button" className="chip hover:border-brand" onClick={onRetry}>თავიდან ცდა</button>}
      </div>
      {shot && (
        <details className="px-4 pb-4 text-sm text-muted">
          <summary className="cursor-pointer">გამოყენებული პრომტი</summary>
          <p className="my-2 leading-relaxed">{shot.prompt}</p>
          <CopyButton text={shot.prompt} />
        </details>
      )}
    </li>
  );
}

export default function Thumbnails() {
  const [title, setTitle] = useState("");
  const [script, setScript] = useState("");
  const [template, setTemplate] = useState(DEFAULT_TEMPLATE);
  const [caption, setCaption] = useState("");
  const [shots, setShots] = useState<(Shot | null)[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [user, setUser] = useState<"loading" | "in" | "out">("loading");

  useOnLoad((p) => {
    const t = p.get("t"); if (t) setTitle(t);
    const saved = localStorage.getItem(STORE); if (saved) setTemplate(saved);
    fetch("/api/my/me").then((r) => r.json()).then((j) => setUser(j.user ? "in" : "out"), () => setUser("out"));
  });

  const changeTemplate = (v: string) => { setTemplate(v); localStorage.setItem(STORE, v); };
  const put = (i: number, s: Shot | null) => setShots((all) => all.map((x, j) => (j === i ? s : x)));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true); setError(null); setShots(Array(VARIANTS).fill(null));
    try {
      const { prompts } = (await (await post("/api/thumbnails/ideas", { title, script, template })).json()) as { prompts: string[] };
      await Promise.all(prompts.map(async (p, i) => put(i, await drawShot(p))));
    } catch (err) {
      setShots([]); setError(err instanceof Error ? err.message : "შეცდომა");
    } finally { setLoading(false); }
  };
  const retry = async (i: number) => {
    const prompt = shots[i]?.prompt;
    if (!prompt) return;
    put(i, null); put(i, await drawShot(prompt));
  };

  return (
    <>
      <PageHead kicker="შეფუთვა" title="თამბნეილები">
        ჩაწერე სათაური და სკრიპტის მოკლე აღწერა, მიიღე 3 განსხვავებული ვარიანტი 1280x720 ზომაში.
      </PageHead>
      <div className="mx-auto max-w-7xl px-4 sm:px-6 mt-8 grid gap-6">
        {user === "out" && (
          <div className="card p-5 flex flex-wrap items-center gap-4 !bg-brand-soft">
            <p className="mr-auto">გენერაციისთვის საჭიროა Google-ით შესვლა, რომ დღიური ლიმიტი მხოლოდ შენ გამოიყენო.</p>
            <a href="/api/auth/login" className="btn-primary">Google-ით შესვლა</a>
          </div>
        )}
        <Section title="რაზეა ვიდეო">
          <form onSubmit={submit} className="grid lg:grid-cols-2 gap-5">
            <div className="grid gap-5 content-start">
              <label className="grid gap-2">
                <span className="font-semibold">ვიდეოს სათაური</span>
                <input className="input" required maxLength={LIMITS.title} value={title} onChange={(e) => setTitle(e.target.value)} />
              </label>
              <label className="grid gap-2">
                <span className="font-semibold">სკრიპტის მოკლე აღწერა</span>
                <textarea className="input min-h-[140px]" maxLength={LIMITS.script} value={script} onChange={(e) => setScript(e.target.value)} placeholder="2-3 წინადადება: რა ხდება ვიდეოში და რა არის მთავარი მომენტი" />
              </label>
            </div>
            <div className="grid gap-2 content-start">
              <label className="grid gap-2">
                <span className="font-semibold">ჩემი პრომტის შაბლონი</span>
                <textarea className="input min-h-[190px]" required maxLength={LIMITS.template} value={template} onChange={(e) => changeTemplate(e.target.value)} />
              </label>
              <p className="text-sm text-muted">{"{title} და {script} ჩანაცვლდება შენი ტექსტით. შაბლონი ამ ბრაუზერში ინახება."}</p>
              {template !== DEFAULT_TEMPLATE && <button type="button" className="chip justify-self-start hover:border-brand" onClick={() => changeTemplate(DEFAULT_TEMPLATE)}>საწყისი შაბლონის დაბრუნება</button>}
            </div>
            <div className="lg:col-span-2">
              <button className="btn-primary" disabled={loading || user !== "in"}>{loading ? "იქმნება…" : "3 ვარიანტის შექმნა"}<Icon name="arrow" className="w-4 h-4" /></button>
            </div>
          </form>
          {error && <ErrorBox message={error} />}
        </Section>

        {shots.length > 0 && (
          <Section title="ვარიანტები">
            <label className="grid gap-2 mb-5 max-w-xl">
              <span className="font-semibold">წარწერა თამბნეილზე (სურვილისამებრ)</span>
              <input className="input" maxLength={60} value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="2-4 სიტყვა" />
            </label>
            <ul className="grid md:grid-cols-2 xl:grid-cols-3 gap-5">
              {shots.map((s, i) => <ShotCard key={i} shot={s} index={i} caption={caption} onRetry={() => retry(i)} />)}
            </ul>
          </Section>
        )}
      </div>
    </>
  );
}
