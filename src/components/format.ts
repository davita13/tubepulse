export { fmt } from "@/lib/analysis";
export function dur(s: number) {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}` : `${m}:${String(sec).padStart(2, "0")}`;
}
export function ago(iso: string) {
  const d = (Date.now() - new Date(iso).getTime()) / 86400000;
  if (d < 1) return "დღეს";
  if (d < 30) return `${Math.floor(d)} დღის წინ`;
  if (d < 365) return `${Math.floor(d / 30)} თვის წინ`;
  return `${Math.floor(d / 365)} წლის წინ`;
}
