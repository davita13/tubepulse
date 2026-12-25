// The studio's data: one JSON file in a private Vercel Blob store. One file, because on the free plan
// every write or listing counts towards 2,000 operations a month, while reads have a larger allowance.
import "server-only";
import { BlobPreconditionFailedError, get, put } from "@vercel/blob";
import { seal, unseal } from "../session";
import { YtError } from "../youtube";
import { DEFAULT_PROMPTS, type Card, type ChannelInfo, type Prompts } from "./types";

/** On the server a card also holds the upload address, which lets anyone who has it send the file. */
export type StoredCard = Omit<Card, "upload"> & { upload?: { size: number; startedAt: string; uri: string } };
type StoredChannel = ChannelInfo & { rt: string };
export type State = { channels: Record<string, StoredChannel>; prompts: Partial<Prompts>; cards: StoredCard[] };

const PATH = "studio/state.json";

/** The store is connected in Vercel with a prefix that starts with STUDIO, next to the public one for images. */
function credentials(): { token: string } | { storeId: string } | null {
  const find = (end: string) => Object.entries(process.env).find(([k, v]) => k.startsWith("STUDIO") && k.endsWith(end) && v)?.[1];
  const storeId = find("STORE_ID");
  if (storeId) return { storeId };
  const token = find("READ_WRITE_TOKEN");
  return token ? { token } : null;
}

export const storeReady = () => credentials() !== null;

function requireStore() {
  const c = credentials();
  if (!c) throw new YtError("სტუდიის საცავი ჯერ არ არის მიერთებული: Vercel → Storage → Blob (Private), პრეფიქსი STUDIO.", 500);
  return c;
}

async function load(): Promise<{ state: State; etag?: string }> {
  const file = await get(PATH, { access: "private", useCache: false, ...requireStore() });
  if (!file || file.statusCode !== 200) return { state: { channels: {}, prompts: {}, cards: [] } };
  return { state: (await new Response(file.stream).json()) as State, etag: file.blob.etag.replace(/^W\//, "") }; // a compressed response marks its etag as weak, which a write would not match
}

export const readState = async () => (await load()).state;

/** Reads, changes and writes the file; starts over if another request wrote it in between. */
export async function changeState<T>(change: (s: State) => T): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const { state, etag } = await load();
    const result = change(state);
    try {
      // Without an etag there is no file yet, and the write fails if someone creates it first.
      await put(PATH, JSON.stringify(state), { access: "private", contentType: "application/json", ...(etag ? { ifMatch: etag } : {}), ...requireStore() });
      return result;
    } catch (e) {
      const raced = e instanceof BlobPreconditionFailedError || (!etag && e instanceof Error && /already exists/i.test(e.message));
      if (!raced || attempt >= 4) throw e;
      await new Promise((r) => setTimeout(r, 100 * (attempt + 1)));
    }
  }
}

export const promptsOf = (s: State): Prompts => ({ ...DEFAULT_PROMPTS, ...s.prompts });
export const channelsOf = (s: State): ChannelInfo[] => Object.values(s.channels).map(({ id, title, thumbnail }) => ({ id, title, thumbnail }));

export function findCard(s: State, id: string): StoredCard {
  const c = s.cards.find((x) => x.id === id);
  if (!c) throw new YtError("ასეთი ბარათი არ არსებობს.", 404);
  return c;
}

/** Drops the upload address before a card leaves the server. */
export function publicCard({ upload, ...c }: StoredCard): Card {
  return upload ? { ...c, upload: { size: upload.size, startedAt: upload.startedAt } } : c;
}

export async function connectChannel(c: ChannelInfo, refreshToken: string) {
  const rt = seal(refreshToken);
  await changeState((s) => { s.channels[c.id] = { ...c, rt }; });
}

export function refreshTokenOf(s: State, channelId: string | null): string {
  const c = channelId ? s.channels[channelId] : undefined;
  const rt = unseal<string>(c?.rt);
  if (!rt) throw new YtError("ეს არხი დაკავშირებული არ არის. გახსენით სტუდიის გვერდი და დააჭირეთ „არხის დაკავშირებას“.", 401);
  return rt;
}
