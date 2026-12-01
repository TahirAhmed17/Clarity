/**
 * Which identity model this server runs (Phase 1). Pure, so it's testable and also usable in proxy.ts.
 *
 *   demo            DATA_MODE=seed: the synthetic demo profile, in-memory synthetic data, no login.
 *   supabase        Supabase Auth configured: every member request needs a signed-in user, mapped to
 *                   their own profile. Never falls back to the demo profile or to seed data.
 *   shared_profile  Legacy single-user mode: a database without auth, LOCAL DEVELOPMENT ONLY (or an
 *                   explicit ALLOW_SHARED_DEMO_PROFILE=true opt-in). Kept so existing local setups work.
 *   misconfigured   Production database without auth and without the opt-in: fail closed (503).
 */
export type AuthMode = "demo" | "supabase" | "shared_profile" | "misconfigured";

export interface AuthModeEnv {
  NODE_ENV?: string;
  DATA_MODE?: string;
  SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  ALLOW_SHARED_DEMO_PROFILE?: string;
}

export function resolveAuthMode(env: AuthModeEnv): AuthMode {
  if (env.DATA_MODE === "seed") return "demo";
  if (env.SUPABASE_URL?.trim() && env.SUPABASE_ANON_KEY?.trim()) return "supabase";
  if (env.NODE_ENV !== "production") return "shared_profile";
  return env.ALLOW_SHARED_DEMO_PROFILE === "true" ? "shared_profile" : "misconfigured";
}

export const authMode = (): AuthMode => resolveAuthMode(process.env);

/**
 * Only same-site, relative destinations inside the app may be used after sign-in. Anything else
 * (absolute URLs, protocol-relative "//", backslashes, unknown areas) falls back to the default.
 */
export function safeNext(next: string | null | undefined, fallback = "/app"): string {
  if (!next || typeof next !== "string") return fallback;
  if (!next.startsWith("/") || next.startsWith("//") || next.includes("\\") || /[\r\n]/.test(next)) return fallback;
  const path = next.split(/[?#]/)[0];
  const allowed = path === "/app" || path.startsWith("/app/") || path === "/onboarding" || path === "/reset-password";
  return allowed ? next : fallback;
}
