import { NextResponse, type NextRequest } from "next/server";
import { authMode } from "@/server/auth/mode";
import { REVIEWER_COOKIE, sessionSecret, verifySession } from "@/server/auth/reviewer-session";
import { createSupabaseProxyClient } from "@/server/auth/supabase";

/**
 * Next 16 proxy (formerly middleware). Two separate gates:
 *  1. The SIMULATED reviewer workspace (/doctor, /api/doctor/*): signed reviewer cookie — unchanged.
 *  2. Real-user mode (Supabase Auth): refreshes the session cookies, sends signed-out visitors to
 *     sign-in, and rejects health-data APIs with 401. Demo/seed mode passes straight through.
 * Pages and APIs verify identity again on the server (resolveIdentity); this is the first check only.
 */

const PUBLIC_API = ["/api/health", "/api/warmup", "/api/auth/"];

async function reviewerGate(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname === "/doctor/sign-in" || pathname === "/api/doctor/session") return NextResponse.next();
  const session = await verifySession(request.cookies.get(REVIEWER_COOKIE)?.value, sessionSecret());
  if (session) return NextResponse.next();
  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: { code: "unauthorized", message: "Reviewer sign-in required." } }, { status: 401 });
  }
  const url = new URL("/doctor/sign-in", request.url);
  url.searchParams.set("next", pathname);
  return NextResponse.redirect(url);
}

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (pathname.startsWith("/doctor") || pathname.startsWith("/api/doctor")) return reviewerGate(request);
  if (authMode() !== "supabase") return NextResponse.next();

  const { client, response } = createSupabaseProxyClient(request, () => NextResponse.next({ request }));
  const { data } = await client.auth.getUser();
  const user = data.user;
  const withCookies = (res: NextResponse) => {
    for (const c of response().cookies.getAll()) res.cookies.set(c);
    return res;
  };

  const protectedPage = pathname === "/app" || pathname.startsWith("/app/") || pathname === "/onboarding";
  const protectedApi = pathname.startsWith("/api/") && !PUBLIC_API.some((p) => pathname === p || pathname.startsWith(p));

  if (!user && protectedPage) {
    const url = new URL("/sign-in", request.url);
    url.searchParams.set("next", pathname + search);
    return withCookies(NextResponse.redirect(url));
  }
  if (!user && protectedApi) {
    return withCookies(NextResponse.json({ error: { code: "unauthenticated", message: "Please sign in to continue." } }, { status: 401 }));
  }
  if (user && (pathname === "/sign-in" || pathname === "/sign-up")) return withCookies(NextResponse.redirect(new URL("/app", request.url)));
  return response();
}

export const config = {
  matcher: ["/app/:path*", "/onboarding", "/api/:path*", "/doctor/:path*", "/sign-in", "/sign-up"],
};
