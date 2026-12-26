"use client";
import { useState } from "react";
import Link from "next/link";
import { ErrorBox, Loading, PageHead, Section, VideoThumb, useApi, useOnLoad, syncUrl } from "../ui";
import { CATEGORIES, DEFAULT_COUNTRY, REGIONS } from "@/lib/options";
import { ago, dur, fmt } from "../format";

type Resp = { region: string; videos: { id: string; title: string; thumbnail: string; channelId: string; channelTitle: string; publishedAt: string; duration: number; views: number; viewsPerDay: number; engagement: number; tags: string[] }[] };

export default function Trending() {
  const [region, setRegion] = useState<string>(DEFAULT_COUNTRY);
  const [cat, setCat] = useState("");
  const { data, error, loading, run } = useApi<Resp>();
  const go = (r: string, c: string) => { setRegion(r); setCat(c); syncUrl({ region: r, category: c }); run(`/api/trending?region=${r}&category=${c}`); };
  useOnLoad((p) => go(p.get("region") || DEFAULT_COUNTRY, p.get("category") || ""));
  return (
    <>
      <PageHead kicker="ახლა" title="ტრენდული ვიდეოები">
        რა არის პოპულარული ამ წუთას. გამოიყენე იდეებისთვის და შეფუთვის შესასწავლად: რა სათაურები და thumbnail-ები მუშაობს.
        <div className="mt-6 flex flex-wrap gap-2">
          {REGIONS.map((r) => <button key={r.code} onClick={() => go(r.code, cat)} className={`chip !py-2 !px-4 ${region === r.code ? "!bg-ink !text-white !border-ink" : "hover:border-brand"}`}>{r.label}</button>)}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {CATEGORIES.map(([id, l]) => <button key={id} onClick={() => go(region, id)} className={`chip ${cat === id ? "!bg-brand !text-white !border-brand" : "hover:border-brand"}`}>{l}</button>)}
        </div>
      </PageHead>
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        {error && <ErrorBox message={error.includes("not found") || error.includes("notFound") ? "ამ ქვეყანაში ამ კატეგორიის ტრენდები არ არის." : error} />}
        {loading && <Loading />}
        {data && !loading && (
          <div className="mt-8">
            <Section title={`ტოპ ${data.videos.length}`}>
              {data.videos.length === 0 && <p className="text-muted">ამ კატეგორიაში ტრენდები არ მოიძებნა.</p>}
              <ul className="divide-y divide-line/60">
                {data.videos.map((x, i) => (
                  <li key={x.id} className="py-3 flex gap-4 items-center">
                    <span className="w-7 text-muted font-semibold tabular">{i + 1}</span>
                    <VideoThumb id={x.id} src={x.thumbnail} title={x.title} duration={dur(x.duration)} />
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold leading-snug line-clamp-2">{x.title}</p>
                      <Link href={`/channel?q=${x.channelId}`} className="text-sm text-muted hover:text-brand-deep">{x.channelTitle}</Link>
                      <p className="text-sm text-muted mt-1 tabular">{fmt(x.views)} ნახვა · {fmt(x.viewsPerDay)}/დღე · {ago(x.publishedAt)} · ჩართულობა {x.engagement}%</p>
                    </div>
                    <Link href={`/video?q=${x.id}`} className="hidden sm:inline-flex chip hover:border-brand">აუდიტი</Link>
                  </li>
                ))}
              </ul>
            </Section>
          </div>
        )}
      </div>
    </>
  );
}
