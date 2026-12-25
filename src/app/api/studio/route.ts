import { handle } from "@/lib/route";
import { loadStudio } from "@/lib/studio/cards";
import { requireOwner } from "@/lib/studio/owner";
import { channelsOf, promptsOf, publicCard, storeReady } from "@/lib/studio/store";
import { DEFAULT_PROMPTS, type StudioData } from "@/lib/studio/types";

export async function GET(req: Request) {
  return handle(async (): Promise<StudioData> => {
    const s = requireOwner(req);
    const user = { id: s.channelId, title: s.title, thumbnail: s.thumbnail };
    if (!storeReady()) return { ready: false, user, channels: [], prompts: DEFAULT_PROMPTS, cards: [] };
    const state = await loadStudio();
    return { ready: true, user, channels: channelsOf(state), prompts: promptsOf(state), cards: state.cards.map(publicCard) };
  });
}
