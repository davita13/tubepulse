import "server-only";
import { YtError } from "../youtube";
import { changeState, promptsOf } from "./store";
import { promptMax, type PromptKind, type Prompts } from "./types";

/** An empty text brings the site's default back. */
export async function savePrompt(kind: PromptKind, text: string): Promise<Prompts> {
  const value = text.trim();
  if (value.length > promptMax(kind)) throw new YtError(`პრომპტი ძალიან გრძელია: მაქსიმუმ ${promptMax(kind)} სიმბოლო.`, 400);
  return changeState((s) => {
    if (value) s.prompts[kind] = value;
    else delete s.prompts[kind];
    return promptsOf(s);
  });
}
