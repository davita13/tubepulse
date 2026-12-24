import { YtError } from "./youtube";

export function fail(e: unknown): Response {
  const status = e instanceof YtError ? e.status : 500;
  const message = e instanceof Error ? e.message : "უცნობი შეცდომა";
  return Response.json({ error: message }, { status: status >= 400 && status < 600 ? status : 500 });
}

export async function handle<T>(fn: () => Promise<T>): Promise<Response> {
  try {
    return Response.json(await fn());
  } catch (e) {
    return fail(e);
  }
}

export function param(req: Request, name: string, max = 200): string {
  return (new URL(req.url).searchParams.get(name) ?? "").trim().slice(0, max);
}

export function bad(message: string): never {
  throw new YtError(message, 400);
}
