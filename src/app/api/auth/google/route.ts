import { connection, NextResponse } from "next/server";
import { appUrl } from "@/server/auth/handlers";
import { authMode, safeNext } from "@/server/auth/mode";
import { createSupabaseServerClient } from "@/server/auth/supabase";
import { getEnv } from "@/server/config/env";

/**
 * GET /api/auth/google?next=… → starts Google sign-in through Supabase (PKCE). The code verifier is
 * kept in an HTTP-only cookie; Clarity never stores Google tokens.
 */
export async function GET(request: Request) {
  await connection(); // always request-time: never prerender an auth redirect at build time
  if (authMode() !== "supabase" || getEnv().GOOGLE_AUTH_ENABLED !== "true") {
    return NextResponse.redirect(appUrl("/sign-in?error=google_unavailable"), { status: 303 });
  }
  const next = safeNext(new URL(request.url).searchParams.get("next"), "/app");
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: appUrl(`/auth/callback?next=${encodeURIComponent(next)}`), skipBrowserRedirect: true },
  });
  if (error || !data.url) return NextResponse.redirect(appUrl("/sign-in?error=oauth_failed"), { status: 303 });
  return NextResponse.redirect(data.url, { status: 303 });
}
