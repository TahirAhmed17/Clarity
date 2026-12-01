import { appUrl, Credentials, destinationAfterSignIn, MESSAGES } from "@/server/auth/handlers";
import { authMode } from "@/server/auth/mode";
import { createSupabaseServerClient } from "@/server/auth/supabase";
import { json } from "@/server/http";
import { log } from "@/server/log";

/**
 * POST { email, password } → creates the account. With email confirmation on (recommended), the
 * response is the same whether or not the email already had an account.
 */
export async function POST(request: Request) {
  if (authMode() !== "supabase") return json({ error: { code: "not_available", message: "Accounts aren't enabled on this server." } }, 404);
  const parsed = Credentials.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    const msg = parsed.error.issues.find((i) => i.path[0] === "password")?.message ?? MESSAGES.invalid;
    return json({ error: { code: "invalid", message: msg } }, 400);
  }
  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.signUp({
      email: parsed.data.email,
      password: parsed.data.password,
      options: { emailRedirectTo: appUrl("/auth/callback?next=/onboarding") },
    });
    if (error) {
      const weak = error.code === "weak_password";
      const limited = error.status === 429;
      log.warn("auth.sign_up_failed", { code: weak ? "weak_password" : limited ? "rate_limited" : "rejected" });
      if (weak) return json({ error: { code: "weak_password", message: "Choose a stronger password (at least 8 characters, not easy to guess)." } }, 400);
      if (limited) return json({ error: { code: "rate_limited", message: "Too many attempts. Please wait a moment and try again." } }, 429);
      // Anything else (including "already registered"): the same neutral answer as success.
      return json({ status: "check_email", message: MESSAGES.checkEmail });
    }
    if (data.session) return json({ status: "signed_in", redirectTo: await destinationAfterSignIn("/onboarding") });
    return json({ status: "check_email", message: MESSAGES.checkEmail });
  } catch {
    log.error("auth.sign_up_error", { code: "unavailable" });
    return json({ error: { code: "unavailable", message: MESSAGES.unavailable } }, 503);
  }
}
