import { NextResponse } from "next/server";
import { appUrl } from "@/server/auth/handlers";
import { authMode } from "@/server/auth/mode";
import { createSupabaseServerClient } from "@/server/auth/supabase";

/** POST → ends the session (revokes it with Supabase and clears the cookies), then goes to sign-in. */
export async function POST() {
  if (authMode() === "supabase") {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
  }
  return NextResponse.redirect(appUrl("/sign-in?signed_out=1"), { status: 303 });
}
