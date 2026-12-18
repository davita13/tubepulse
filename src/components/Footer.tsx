import Link from "next/link";
import { TOOLS } from "./nav";

export default function Footer() {
  return (
    <footer className="bg-night text-[#f4efe8] mt-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-12 grid gap-8 md:grid-cols-3">
        <div>
          <p className="font-caps text-2xl text-white">DG Creator Analytics</p>
          <p className="mt-3 text-[#a9a39b] leading-relaxed">შექმენი კონტენტი, რომელიც მუშაობს — ციფრებით, არა ინტუიციით.</p>
        </div>
        <div className="grid grid-cols-2 gap-2 text-[15px]">
          {TOOLS.map((t) => <Link key={t.href} href={t.href} className="text-[#d8d1c7] hover:text-white">{t.label}</Link>)}
        </div>
        <div className="text-sm text-[#a9a39b] leading-relaxed">
          მონაცემები: YouTube Data API. ქულები სავარაუდოა და ეფუძნება საჯარო მონაცემებს და DG Creator კურსის მეთოდოლოგიას.
          <a href="https://dgcreator.pro/" target="_blank" rel="noreferrer" className="block mt-3 text-brand-tint hover:text-white">dgcreator.pro →</a>
        </div>
      </div>
      <div className="border-t border-night-line py-5 text-center text-sm text-[#a9a39b]">© DG Creator</div>
    </footer>
  );
}
