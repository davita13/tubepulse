"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { DEFAULT_TEMPLATE, LIMITS, TITLES } from "@/lib/thumbnail-config";
import Icon from "../Icon";
import { CopyButton, ErrorBox, PageHead, Section, useOnLoad } from "../ui";

const W = 1280, H = 720;
const STORE = "tp_thumb_template";

/** No image and no error yet means it is still being drawn. */
type Shot = { title: string; prompt: string; img: HTMLImageElement | null; error: string | null };

async function post(url: string, body: unknown): Promise<Response> {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "შეცდომა. სცადეთ თავიდან.");
  return res;
}

async function drawShot(title: string, prompt: string): Promise<Shot> {
  try {
    const url = URL.createObjectURL(await (await post("/api/thumbnails/image", { prompt })).blob());
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return { title, prompt, img, error: null };
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch (e) {
    return { title, prompt, img: null, error: e instanceof Error ? e.message : "შეცდომა" };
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

function ShotCard({ shot, index, onRetry }: { shot: Shot; index: number; onRetry: () => void }) {
  const [caption, setCaption] = useState("");
  const ref = useRef<HTMLCanvasElement>(null);
  const { img, title, prompt, error } = shot;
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
      {img ? <canvas ref={ref} width={W} height={H} role="img" aria-label={`თამბნეილი: ${title}`} className="w-full h-auto block" />
        : error ? <div role="alert" className="aspect-video grid place-items-center p-5 text-center text-bad bg-red-50">{error}</div>
        : <div className="aspect-video skeleton !rounded-none" aria-busy />}
      <p className="px-4 pt-4 font-semibold leading-snug break-words">{index + 1}. {title}</p>
      {img && (
        <label className="px-4 pt-3 grid gap-1.5 text-sm text-muted">
          წარწერა სურათზე (სურვილისამებრ)
          <input className="input !min-h-[44px] !py-2 text-ink" maxLength={60} value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="2-4 სიტყვა" />
        </label>
      )}
      <div className="p-4 flex flex-wrap items-center gap-2 mt-auto">
        {img && <button type="button" className="btn-primary !min-h-[44px] !py-2 !px-4 text-[15px]" onClick={download}>ჩამოტვირთვა</button>}
        {error && <button type="button" className="chip hover:border-brand" onClick={onRetry}>თავიდან ცდა</button>}
      </div>
      {prompt && (
        <details className="px-4 pb-4 text-sm text-muted">
          <summary className="cursor-pointer">გამოყენებული პრომტი</summary>
          <p className="my-2 leading-relaxed">{prompt}</p>
          <CopyButton text={prompt} />
        </details>
      )}
    </li>
  );
}

export default function Thumbnails() {
  const [titles, setTitles] = useState<string[]>(Array(TITLES).fill(""));
  const [script, setScript] = useState("");
  const [template, setTemplate] = useState(DEFAULT_TEMPLATE);
  const [shots, setShots] = useState<Shot[]>([]);
  const [runId, setRunId] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [user, setUser] = useState<"loading" | "in" | "out">("loading");

  const changeTitle = (i: number, v: string) => setTitles((all) => all.map((x, j) => (j === i ? v : x)));
  const filled = titles.map((t) => t.trim()).filter(Boolean);

  useOnLoad((p) => {
    const t = p.get("t"); if (t) changeTitle(0, t);
    const saved = localStorage.getItem(STORE); if (saved) setTemplate(saved);
    fetch("/api/my/me").then((r) => r.json()).then((j) => setUser(j.user ? "in" : "out"), () => setUser("out"));
  });

  const changeTemplate = (v: string) => { setTemplate(v); localStorage.setItem(STORE, v); };
  const put = (i: number, s: Shot) => setShots((all) => all.map((x, j) => (j === i ? s : x)));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true); setError(null); setRunId((n) => n + 1);
    setShots(filled.map((title) => ({ title, prompt: "", img: null, error: null })));
    try {
      const { prompts } = (await (await post("/api/thumbnails/ideas", { titles: filled, script, template })).json()) as { prompts: string[] };
      await Promise.all(prompts.map(async (p, i) => put(i, await drawShot(filled[i], p))));
    } catch (err) {
      setShots([]); setError(err instanceof Error ? err.message : "შეცდომა");
    } finally { setLoading(false); }
  };
  const retry = async (i: number) => {
    const { title, prompt } = shots[i];
    put(i, { title, prompt, img: null, error: null });
    put(i, await drawShot(title, prompt));
  };

  return (
    <>
      <PageHead kicker="შეფუთვა" title="თამბნეილები">
        ჩაწერე ვიდეოს 3 სათაური და მიიღე თითოს შესაბამისი თამბნეილი 1280x720 ზომაში.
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
              {titles.map((t, i) => (
                <label key={i} className="grid gap-2">
                  <span className="font-semibold">სათაური {i + 1}</span>
                  <input className="input" required={i === 0} maxLength={LIMITS.title} value={t} onChange={(e) => changeTitle(i, e.target.value)} />
                </label>
              ))}
              <label className="grid gap-2">
                <span className="font-semibold">სკრიპტის მოკლე აღწერა</span>
                <textarea className="input min-h-[140px]" maxLength={LIMITS.script} value={script} onChange={(e) => setScript(e.target.value)} placeholder="2-3 წინადადება: რა ხდება ვიდეოში და რა არის მთავარი მომენტი" />
              </label>
            </div>
            <div className="grid gap-2 content-start">
              <label className="grid gap-2">
                <span className="font-semibold">ჩემი პრომტის შაბლონი</span>
                <textarea className="input min-h-[300px]" required maxLength={LIMITS.template} value={template} onChange={(e) => changeTemplate(e.target.value)} />
              </label>
              <p className="text-sm text-muted">{"{title} და {script} ჩანაცვლდება შენი ტექსტით. შაბლონი ამ ბრაუზერში ინახება."}</p>
              {template !== DEFAULT_TEMPLATE && <button type="button" className="chip justify-self-start hover:border-brand" onClick={() => changeTemplate(DEFAULT_TEMPLATE)}>საწყისი შაბლონის დაბრუნება</button>}
            </div>
            <div className="lg:col-span-2">
              <button className="btn-primary" disabled={loading || user !== "in" || !filled.length}>{loading ? "იქმნება…" : `${filled.length || TITLES} თამბნეილის შექმნა`}<Icon name="arrow" className="w-4 h-4" /></button>
            </div>
          </form>
          {error && <ErrorBox message={error} />}
        </Section>

        {shots.length > 0 && (
          <Section title="თამბნეილები სათაურების მიხედვით">
            <ul className="grid md:grid-cols-2 xl:grid-cols-3 gap-5">
              {shots.map((s, i) => <ShotCard key={`${runId}-${i}`} shot={s} index={i} onRetry={() => retry(i)} />)}
            </ul>
          </Section>
        )}
      </div>
    </>
  );
}
