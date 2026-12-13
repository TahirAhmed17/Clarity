import type { ServerEnv } from "./config/env";

/**
 * Limits for the website's AI routes, so one visitor can't use up the shared Gemini allowance.
 * In memory, for a single always-on server. The offline engine costs nothing and isn't limited.
 */
const WINDOW_MS = 60_000;
export const PER_CLIENT = 20;
export const PER_SERVER = 120;

export class RateLimitedError extends Error {
  readonly code = "rate_limited";
  readonly userMessage = "That's a lot of questions at once. Please wait a minute and try again. If this is an emergency, call 112 in India or your local emergency number.";
  constructor() {
    super("Too many AI requests.");
    this.name = "RateLimitedError";
  }
}

const hits = new Map<string, number[]>();

export function checkAiLimit(request: Request, env: Pick<ServerEnv, "AI_ENGINE">, now = Date.now()) {
  if (env.AI_ENGINE === "mock") return;
  // The address is a hint that a client can fake, which is why the server-wide limit exists too.
  const client = `c:${request.headers.get("x-forwarded-for")?.split(",")[0].trim().slice(0, 64) || "local"}`;
  for (const [k, times] of hits) if (times.at(-1)! <= now - WINDOW_MS) hits.delete(k);
  const recent = (k: string) => (hits.get(k) ?? []).filter((t) => t > now - WINDOW_MS);
  const [mine, all] = [recent(client), recent("server")];
  if (mine.length >= PER_CLIENT || all.length >= PER_SERVER) throw new RateLimitedError();
  hits.set(client, [...mine, now]);
  hits.set("server", [...all, now]);
}
