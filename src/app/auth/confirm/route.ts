import type { EmailOtpType } from "@supabase/supabase-js";
import { connection, NextResponse } from "next/server";
import { appUrl, destinationAfterSignIn } from "@/server/auth/handlers";
import { authMode } from "@/server/auth/mode";
import { createSupabaseServerClient } from "@/server/auth/supabase";
import { log } from "@/server/log";

const TYPES: EmailOtpType[] = ["signup", "email", "recovery", "invite", "email_change"];

/**
 * GET /auth/confirm?token_hash=…&type=…&next=… — for email templates that use {{ .TokenHash }}.
 * Works even when the link is opened on a different device from the one used to sign up.
 */
export async function GET(request: Request) {
  await connection(); // always request-time: never prerender an auth redirect at build time
  if (authMode() !== "supabase") return NextResponse.redirect(appUrl("/app"), { status: 303 });
  const params = new URL(request.url).searchParams;
  const tokenHash = params.get("token_hash");
  const type = params.get("type") as EmailOtpType | null;
  if (!tokenHash || tokenHash.length > 512 || !type || !TYPES.includes(type)) {
    return NextResponse.redirect(appUrl("/sign-in?error=invalid_link"), { status: 303 });
  }
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
  if (error) {
    log.warn("auth.otp_verify_failed", { code: error.code ?? "rejected" });
    return NextResponse.redirect(appUrl("/sign-in?error=link_expired"), { status: 303 });
  }
  const next = type === "recovery" ? "/reset-password" : params.get("next");
  return NextResponse.redirect(appUrl(await destinationAfterSignIn(next)), { status: 303 });
}
