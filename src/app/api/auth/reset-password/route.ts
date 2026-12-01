import { NewPassword } from "@/server/auth/handlers";
import { authMode } from "@/server/auth/mode";
import { createSupabaseServerClient } from "@/server/auth/supabase";
import { json } from "@/server/http";
import { log } from "@/server/log";

/** POST { password } → sets a new password for the user signed in through a recovery link. */
export async function POST(request: Request) {
  if (authMode() !== "supabase") return json({ error: { code: "not_available", message: "Accounts aren't enabled on this server." } }, 404);
  const parsed = NewPassword.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ error: { code: "invalid", message: parsed.error.issues[0]?.message ?? "Choose a stronger password." } }, 400);
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return json({ error: { code: "link_expired", message: "This reset link has expired. Request a new one." } }, 401);
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    const same = error.code === "same_password";
    log.warn("auth.reset_failed", { code: same ? "same_password" : "rejected" });
    return json({ error: { code: "rejected", message: same ? "Choose a password you haven't used before." : "Choose a stronger password (at least 8 characters, not easy to guess)." } }, 400);
  }
  return json({ status: "updated", redirectTo: "/app" });
}
