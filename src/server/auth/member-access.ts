/**
 * Member access (M4.4).
 *
 * Clarity has NO member sign-in yet: every member request acts as the single SYNTHETIC demo profile
 * (see getCurrentProfileId). That's fine for seed mode and local development, but a production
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
  NODE_ENV?: string;
  DATA_MODE?: string;
  ALLOW_SHARED_DEMO_PROFILE?: string;
}

/** Whether the shared synthetic demo profile may be served under this configuration. */
export function sharedDemoProfileAllowed(env: MemberAccessEnv): boolean {
  if (env.DATA_MODE === "seed") return true; // in-memory synthetic data only
  if (env.NODE_ENV !== "production") return true; // local development
  return env.ALLOW_SHARED_DEMO_PROFILE === "true"; // explicit, deliberate opt-in
}

export function assertSharedDemoProfileAllowed(env: MemberAccessEnv = process.env) {
  if (!sharedDemoProfileAllowed(env)) throw new MemberAccessNotConfiguredError();
}
