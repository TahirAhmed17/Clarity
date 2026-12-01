import { connection, NextResponse } from "next/server";
import { appUrl, callbackErrorCode, destinationAfterSignIn } from "@/server/auth/handlers";
import { authMode } from "@/server/auth/mode";
import { createSupabaseServerClient } from "@/server/auth/supabase";
import { log } from "@/server/log";

/**
 * GET /auth/callback?code=…&next=… — completes Google sign-in, email confirmation and password
 * recovery (PKCE). Only the one-time code travels in the URL, and it's exchanged on the server.
 */
export async function GET(request: Request) {
  await connection(); // always request-time: never prerender an auth redirect at build time
  if (authMode() !== "supabase") return NextResponse.redirect(appUrl("/app"), { status: 303 });
  const params = new URL(request.url).searchParams;
  const providerError = callbackErrorCode(params);
  if (providerError) return NextResponse.redirect(appUrl(`/sign-in?error=${providerError}`), { status: 303 });

  const code = params.get("code");
  if (!code || code.length > 512) return NextResponse.redirect(appUrl("/sign-in?error=invalid_link"), { status: 303 });

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    log.warn("auth.code_exchange_failed", { code: error.code ?? "rejected" });
    return NextResponse.redirect(appUrl("/sign-in?error=link_expired"), { status: 303 });
  }
  return NextResponse.redirect(appUrl(await destinationAfterSignIn(params.get("next"))), { status: 303 });
}
