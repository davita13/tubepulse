// Draws a thumbnail with an optional Georgian caption. Image models misspell Georgian, so the site adds the text itself.
export const W = 1280, H = 720;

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
export function paint(canvas: HTMLCanvasElement, img: HTMLImageElement, caption: string) {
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
