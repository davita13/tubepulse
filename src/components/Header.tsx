"use client";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { TOOLS } from "./nav";
import Icon from "./Icon";

export default function Header() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-40 bg-white/90 backdrop-blur border-b border-line">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 h-[72px] flex items-center gap-6">
        <Link href="/" className="flex items-center gap-2 shrink-0" onClick={() => setOpen(false)}>
          <Image src="/brand/logo.png" alt="DG Creator" width={132} height={44} priority />
          <span className="hidden sm:inline-block xl:hidden 2xl:inline-block text-xs font-semibold uppercase tracking-wider text-brand-deep bg-brand-soft border border-brand-tint/60 rounded-full px-2.5 py-1">Analytics</span>
        </Link>
        <nav className="hidden xl:flex items-center gap-0.5 ml-auto">
          {TOOLS.map((t) => (
            <Link key={t.href} href={t.href}
              className={`px-2.5 py-2 rounded-lg text-[15px] font-medium whitespace-nowrap transition-colors ${path === t.href ? "text-brand-deep bg-brand-soft" : "text-muted hover:text-ink hover:bg-paper"}`}>
              {t.short}
            </Link>
          ))}
        </nav>
        <a href="https://dgcreator.pro/" target="_blank" rel="noreferrer" className="hidden xl:inline-flex btn-primary !min-h-[44px] !py-2 !px-4 text-[15px]">კურსი</a>
        <button className="xl:hidden ml-auto p-2 rounded-lg hover:bg-paper" aria-label="მენიუ" aria-expanded={open} onClick={() => setOpen(!open)}>
          <Icon name={open ? "x" : "menu"} className="w-6 h-6" />
        </button>
      </div>
      {open && (
        <nav className="xl:hidden border-t border-line bg-white px-4 py-3 grid gap-1">
          {TOOLS.map((t) => (
            <Link key={t.href} href={t.href} onClick={() => setOpen(false)}
              className={`flex items-center gap-3 px-3 py-3 rounded-xl ${path === t.href ? "bg-brand-soft text-brand-deep" : "hover:bg-paper"}`}>
              <Icon name={t.icon} /> <span className="font-medium">{t.label}</span>
            </Link>
          ))}
        </nav>
      )}
    </header>
  );
}
