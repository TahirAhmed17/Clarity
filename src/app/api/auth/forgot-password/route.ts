import { appUrl, EmailOnly, MESSAGES } from "@/server/auth/handlers";
import { authMode } from "@/server/auth/mode";
import { createSupabaseServerClient } from "@/server/auth/supabase";
import { json } from "@/server/http";
import { log } from "@/server/log";

/** POST { email } → always the same answer, whether or not the account exists. */
export async function POST(request: Request) {
  if (authMode() !== "supabase") return json({ error: { code: "not_available", message: "Accounts aren't enabled on this server." } }, 404);
  const parsed = EmailOnly.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ error: { code: "invalid", message: "Enter a valid email address." } }, 400);
  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, { redirectTo: appUrl("/auth/callback?next=/reset-password") });
    if (error) log.warn("auth.reset_request_failed", { code: error.status === 429 ? "rate_limited" : "rejected" });
  } catch {
    log.error("auth.reset_request_error", { code: "unavailable" });
  }
  return json({ status: "sent", message: MESSAGES.resetSent });
}
