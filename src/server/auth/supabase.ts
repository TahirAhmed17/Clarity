import { createServerClient, type CookieOptions } from "@supabase/ssr";
import type { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";

/**
 * Server-only Supabase clients (Phase 1). Clarity never creates a browser client: sign-in, sign-up,
 * OAuth, recovery and sign-out all run on the server, so the session cookies can be HTTP-only and no
 * token is ever readable by page scripts. The anon key is only used here.
 */

const COOKIE_OPTIONS: CookieOptions = {
  httpOnly: true,
  sameSite: "lax",
  path: "/",
  secure: process.env.NODE_ENV === "production",
};

function config() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Supabase Auth is not configured (SUPABASE_URL / SUPABASE_ANON_KEY).");
  return { url, key };
}

/** For Server Components, Route Handlers and Server Actions. */
export async function createSupabaseServerClient() {
  const { url, key } = config();
  const store = await cookies();
  return createServerClient(url, key, {
    cookieOptions: COOKIE_OPTIONS,
    auth: { flowType: "pkce", detectSessionInUrl: false, persistSession: true },
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) store.set(name, value, { ...options, ...COOKIE_OPTIONS });
        } catch {
          // Server Components can't set cookies; the proxy refreshes the session on the next request.
        }
      },
    },
  });
}

/** For proxy.ts: refreshes the session cookies on the response as requests pass through. */
export function createSupabaseProxyClient(request: NextRequest, response: () => NextResponse) {
  const { url, key } = config();
  let res = response();
  const client = createServerClient(url, key, {
    cookieOptions: COOKIE_OPTIONS,
    auth: { flowType: "pkce", detectSessionInUrl: false, persistSession: true },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const { name, value } of list) request.cookies.set(name, value);
        res = response();
        for (const { name, value, options } of list) res.cookies.set(name, value, { ...options, ...COOKIE_OPTIONS });
      },
    },
  });
  return { client, response: () => res };
}
