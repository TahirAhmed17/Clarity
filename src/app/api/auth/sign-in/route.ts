import { Credentials, destinationAfterSignIn, MESSAGES } from "@/server/auth/handlers";
import { authMode } from "@/server/auth/mode";
import { createSupabaseServerClient } from "@/server/auth/supabase";
import { json } from "@/server/http";
import { log } from "@/server/log";

/** POST { email, password, next? } → signs in with Supabase; the session lives in HTTP-only cookies. */
export async function POST(request: Request) {
  if (authMode() !== "supabase") return json({ error: { code: "not_available", message: "Accounts aren't enabled on this server." } }, 404);
  const parsed = Credentials.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ error: { code: "invalid", message: MESSAGES.signInFailed } }, 400);
  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.signInWithPassword({ email: parsed.data.email, password: parsed.data.password });
    if (error) {
      const limited = error.status === 429;
      log.warn("auth.sign_in_failed", { code: limited ? "rate_limited" : "rejected" });
      return json(
        { error: { code: limited ? "rate_limited" : "invalid", message: limited ? "Too many attempts. Please wait a moment and try again." : MESSAGES.signInFailed } },
        limited ? 429 : 401,
      );
    }
    return json({ redirectTo: await destinationAfterSignIn(parsed.data.next) });
  } catch {
    log.error("auth.sign_in_error", { code: "unavailable" });
    return json({ error: { code: "unavailable", message: MESSAGES.unavailable } }, 503);
  }
}
