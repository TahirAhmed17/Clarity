import { resolveAuthMode } from "./mode";

/**
 * Member access (M4.4).
 *
 * Clarity has NO member sign-in yet: every member request acts as the single SYNTHETIC demo profile
 * (see auth/identity.ts). That's fine for seed mode and local development, but a production
 * server connected to a real database would show that profile's records to anyone who can reach it.
 * This guard fails closed in exactly that case, until Supabase Auth replaces the shared profile.
 */

export class MemberAccessNotConfiguredError extends Error {
  readonly code = "member_access_not_configured";
  readonly userMessage =
    "Member sign-in isn't set up on this server, so health data isn't available here. Run Clarity in seed mode (synthetic data) or locally.";
  constructor() {
    super("Member sign-in is not configured for a production database deployment.");
    this.name = "MemberAccessNotConfiguredError";
  }
}

export interface MemberAccessEnv {
  SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  NODE_ENV?: string;
  DATA_MODE?: string;
  ALLOW_SHARED_DEMO_PROFILE?: string;
}

/**
 * Whether the shared demo profile may be served under this configuration (no member sign-in).
 * Phase 1: delegates to resolveAuthMode — true for demo (seed) and the legacy local shared-profile
 * mode; false when Supabase Auth is configured (real users) or when a production database has neither.
 */
export function sharedDemoProfileAllowed(env: MemberAccessEnv): boolean {
  const mode = resolveAuthMode(env);
  return mode === "demo" || mode === "shared_profile";
}

export function assertSharedDemoProfileAllowed(env: MemberAccessEnv = process.env) {
  if (!sharedDemoProfileAllowed(env)) throw new MemberAccessNotConfiguredError();
}
