import type { Card } from "@/lib/studio/types";
import { ApiError, api, type Changed } from "./api";

type Finish = (Changed & { done: true }) | { done: false; received: number; size: number };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Sends the rest of the file. fetch() can't report upload progress, so this uses XMLHttpRequest. */
function send(url: string, file: File, from: number, onProgress: (sent: number) => void) {
  return new Promise<void>((resolve) => {
    const x = new XMLHttpRequest();
    x.open("PUT", url);
    x.setRequestHeader("Content-Type", file.type || "video/*");
    if (from) x.setRequestHeader("Content-Range", `bytes ${from}-${file.size - 1}/${file.size}`);
    x.upload.onprogress = (e) => onProgress(from + e.loaded);
    x.onloadend = () => resolve(); // success or not, the server asks YouTube what has arrived
    x.send(from ? file.slice(from) : file);
  });
}

/** Uploads the video from the browser to YouTube and carries on from the same place when the connection drops. */
export async function uploadVideo(card: Card, file: File, onProgress: (share: number) => void): Promise<Changed> {
  const { uploadUrl } = await api<{ uploadUrl: string }>("POST", `/cards/${card.id}/upload`, { size: file.size, type: file.type });
  let from = 0;
  for (let failures = 0; failures < 6; ) {
    await send(uploadUrl, file, from, (sent) => onProgress(sent / file.size));
    let r: Finish;
    try {
      r = await api<Finish>("POST", `/cards/${card.id}/finish`);
    } catch (e) {
      if (e instanceof ApiError && e.status < 500 && e.status !== 429) throw e;
      failures++;
      await wait(2000 * failures);
      continue;
    }
    if (r.done) return r;
    failures = r.received > from ? 1 : failures + 1;
    from = r.received;
    await wait(1500 * failures);
  }
  throw new Error("კავშირი გაწყდა და ატვირთვა ვერ დასრულდა. შეამოწმე ინტერნეტი და სცადე თავიდან.");
}
