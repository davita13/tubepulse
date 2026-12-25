import "server-only";
import { YtError } from "../youtube";

export type Content = { type: "text"; text: string } | { type: "image"; data: string; mimeType: string };

/** Runs a tool and turns the site's own errors (quota, bad key) into a message Claude can pass on. */
export async function reply(fn: () => Promise<Content[]>): Promise<{ content: Content[]; isError?: boolean }> {
  try {
    return { content: await fn() };
  } catch (e) {
    if (!(e instanceof YtError)) console.error("MCP tool failed:", e);
    return { isError: true, content: [{ type: "text" as const, text: e instanceof YtError ? e.message : "სერვერზე შეცდომა მოხდა." }] };
  }
}

export const answer = (fn: () => Promise<unknown>) => reply(async () => [{ type: "text", text: JSON.stringify(await fn()) }]);
