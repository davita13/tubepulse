// Puts a Georgian caption on a thumbnail, laid out like the preview in components/thumb-canvas.ts.
// The letters are drawn as outlines, so the server needs no installed fonts.
import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { parse, type Font } from "opentype.js";
import sharp from "sharp";
import { HEIGHT, WIDTH } from "./thumbnails";

let font: Promise<Font> | undefined;
const loadFont = () => (font ??= readFile(path.join(process.cwd(), "public/fonts/bpg-caps.ttf")).then((b) => parse(new Uint8Array(b).buffer)));

function wrap(f: Font, text: string, size: number, max: number) {
  const lines: string[] = [];
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const joined = lines.length ? `${lines[lines.length - 1]} ${word}` : word;
    if (lines.length && f.getAdvanceWidth(joined, size) <= max) lines[lines.length - 1] = joined;
    else lines.push(word);
  }
  return lines;
}

export async function captionImage(image: Buffer, caption: string): Promise<Buffer> {
  const f = await loadFont();
  const max = WIDTH * 0.56;
  let size = 140, lines: string[] = [];
  for (; size >= 44; size -= 4) {
    lines = wrap(f, caption, size, max);
    if (lines.length * size * 1.12 <= HEIGHT * 0.78 && lines.every((l) => f.getAdvanceWidth(l, size) <= max)) break;
  }
  const step = size * 1.12, middle = ((f.ascender + f.descender) / f.unitsPerEm / 2) * size;
  const top = HEIGHT / 2 - ((lines.length - 1) * step) / 2 + middle;
  const d = lines.map((l, i) => f.getPath(l, 56, top + i * step, size).toPathData(1)).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}"><path d="${d}" fill="none" stroke="#121212" stroke-width="${size * 0.2}" stroke-linejoin="round"/><path d="${d}" fill="#fff"/></svg>`;
  return sharp(image).rotate().resize(WIDTH, HEIGHT, { fit: "cover" }).composite([{ input: Buffer.from(svg) }]).jpeg({ quality: 95 }).toBuffer();
}
