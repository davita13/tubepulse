import Link from "next/link";
import { TOOLS } from "@/components/nav";
import Icon from "@/components/Icon";

export default function Home() {
  return (
    <>
      <section className="relative overflow-hidden bg-gradient-to-b from-cream via-paper to-white">
        <div className="absolute -right-32 -top-32 w-[520px] h-[520px] rounded-full bg-brand/10 blur-3xl" aria-hidden />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 py-16 sm:py-24 grid lg:grid-cols-[1.2fr_1fr] gap-12 items-center">
          <div>
            <p className="chip !bg-white"><span className="w-2 h-2 rounded-full bg-brand" />YouTube ანალიტიკა ქართულად</p>
            <h1 className="font-caps text-4xl sm:text-6xl leading-[1.1] mt-5">შენი YouTube არხი, <span className="text-brand">ციფრებში</span></h1>
            <p className="mt-5 text-lg sm:text-xl text-muted leading-relaxed max-w-xl">
              იპოვე თემები, რომლებსაც ეძებენ, გააანალიზე კონკურენტები და შეამოწმე ვიდეო ატვირთვამდე. ყველაფერი DG Creator-ის კურსის მეთოდოლოგიით.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/keywords" className="btn-primary text-lg">დაიწყე კვლევა<Icon name="arrow" className="w-5 h-5" /></Link>
              <Link href="/niche" className="inline-flex items-center gap-2 px-5 min-h-[48px] rounded-xl border-2 border-ink font-semibold hover:bg-ink hover:text-white transition-colors">შეამოწმე ნიშა</Link>
            </div>
          </div>
          <div className="card p-6 shadow-[0_30px_60px_-30px_rgba(25,26,28,.35)]">
            <p className="text-sm text-muted">მაგალითი · საკვანძო სიტყვის ქულა</p>
            <p className="font-semibold text-lg mt-1">„youtube არხის გახსნა“</p>
            <div className="mt-5 grid grid-cols-3 gap-3 text-center">
              {[["67", "ქულა", "text-good"], ["72", "მოთხოვნა", "text-brand"], ["41", "კონკურენცია", "text-warn"]].map(([v, l, c]) => (
                <div key={l} className="rounded-xl bg-paper border border-line p-3"><p className={`text-3xl font-bold ${c}`}>{v}</p><p className="text-xs text-muted mt-1">{l}</p></div>
              ))}
            </div>
            <ul className="mt-5 space-y-2 text-[15px]">
              {["ქულა 30+ = მწვანე შუქი (გაკვ. 2.13)", "5x outlier = ნიშა ცოცხალია", "სათაური ≤ 60 სიმბოლო, keyword წინ"].map((t) => (
                <li key={t} className="flex gap-2"><Icon name="check" className="w-5 h-5 text-good shrink-0" />{t}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 sm:px-6 py-16">
        <h2 className="font-caps text-3xl sm:text-4xl">ინსტრუმენტები</h2>
        <p className="text-muted text-lg mt-2">ექვსი ხელსაწყო, რომელიც კურსის ყველა ეტაპს ფარავს: ნიშიდან ატვირთვამდე.</p>
        <div className="mt-8 grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {TOOLS.map((t) => (
            <Link key={t.href} href={t.href} className="card p-6 group hover:border-brand hover:-translate-y-0.5 transition-all">
              <span className="w-12 h-12 rounded-xl bg-brand-soft text-brand grid place-items-center group-hover:bg-brand group-hover:text-white transition-colors"><Icon name={t.icon} className="w-6 h-6" /></span>
              <h3 className="font-bold text-xl mt-4">{t.label}</h3>
              <p className="text-muted mt-2 leading-relaxed">{t.desc}</p>
              <span className="inline-flex items-center gap-1 mt-4 text-brand-deep font-semibold">გახსნა<Icon name="arrow" className="w-4 h-4" /></span>
            </Link>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="rounded-[24px] bg-night text-white p-8 sm:p-12 grid md:grid-cols-[1.5fr_1fr] gap-8 items-center">
          <div>
            <h2 className="font-caps text-3xl">ციფრები, რომლებიც კურსში ისწავლე</h2>
            <p className="text-[#c9c2b8] mt-3 text-lg leading-relaxed">ყველა შემოწმება მიბმულია კონკრეტულ გაკვეთილზე: 2.13 ნიშის ვალიდაცია, 6.6 სათაურები, 8.12 აღწერა, 9.1 ატვირთვის წინა ჩამონათვალი.</p>
          </div>
          <a href="https://dgcreator.pro/" target="_blank" rel="noreferrer" className="btn-primary justify-self-start md:justify-self-end text-lg">DG Creator კურსი<Icon name="arrow" className="w-5 h-5" /></a>
        </div>
      </section>
    </>
  );
}
