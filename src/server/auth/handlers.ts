import { z } from "zod";
import { getEnv } from "../config/env";
import { getRepository } from "../data";
import { log } from "../log";
import { safeNext } from "./mode";
import { createSupabaseServerClient } from "./supabase";

/**
 * Shared server-side auth logic for the /api/auth/* and /auth/* routes (Phase 1).
 * Messages are deliberately generic so they never reveal whether an email has an account.
 */

export const Credentials = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(8, "Use at least 8 characters.").max(128),
  next: z.string().max(300).optional(),
});
export const EmailOnly = z.object({ email: z.string().trim().toLowerCase().email().max(254) });
export const NewPassword = z.object({ password: z.string().min(8, "Use at least 8 characters.").max(128) });

export const MESSAGES = {
  signInFailed: "That email and password don't match an account, or the email hasn't been confirmed yet.",
  checkEmail: "Check your inbox to confirm your email address, then sign in.",
  resetSent: "If an account exists for that email, we've sent a link to reset the password.",
  invalid: "Please check the details and try again.",
  unavailable: "Sign-in is unavailable right now. Please try again shortly.",
} as const;

export function appUrl(path: string) {
  return new URL(path, getEnv().APP_URL).toString();
}

/** Where to send someone right after a session is established. */
export async function destinationAfterSignIn(next: string | null | undefined) {
  const target = safeNext(next, "/app");
  if (target.startsWith("/reset-password")) return target;
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return "/sign-in";
  const repo = await getRepository();
  if (repo.mode !== "database") return "/sign-in?error=unavailable";
  const meta = data.user.user_metadata as { full_name?: string; name?: string } | undefined;
  // Idempotent: a repeated callback or refresh returns the same profile.
  const profile = await repo.findOrCreateProfileForAuthUser({ authUserId: data.user.id, email: data.user.email ?? null, name: meta?.full_name ?? meta?.name ?? null });
  const onboarding = await repo.getOnboarding(profile.id);
  return onboarding.status === "not_started" ? "/onboarding" : target;
}

/** Maps a Supabase/OAuth error into one of our own short codes (never echoes provider text). */
export function callbackErrorCode(params: URLSearchParams): string | null {
  const err = params.get("error");
  if (!err) return null;
  log.warn("auth.callback_error", { code: err === "access_denied" ? "access_denied" : "provider_error" });
  return err === "access_denied" ? "oauth_cancelled" : "oauth_failed";
}
