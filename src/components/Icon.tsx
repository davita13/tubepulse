const P: Record<string, string> = {
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm9 16-4.35-4.35",
  channel: "M4 6h16v12H4zM9 10l5 2-5 2z",
  video: "M3 6h13v12H3zM16 10l5-3v10l-5-3",
  image: "M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6M15.5 9h.01",
  calendar: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
  title: "M4 6h16M4 12h10M4 18h7",
  niche: "M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12v9M12 12 4 7.5",
  trend: "M3 17l6-6 4 4 8-8M15 7h6v6",
  check: "M5 12l5 5L20 7",
  x: "M6 6l12 12M18 6 6 18",
  warn: "M12 4 2 20h20zM12 10v4M12 17v.5",
  copy: "M8 8h12v12H8zM4 16V4h12",
  arrow: "M5 12h14M13 6l6 6-6 6",
  menu: "M4 7h16M4 12h16M4 17h16",
};
export default function Icon({ name, className = "w-5 h-5" }: { name: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={P[name] ?? P.search} />
    </svg>
  );
}
