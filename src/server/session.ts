import { cookies } from "next/headers";
import { connection } from "next/server";
import { assertSharedDemoProfileAllowed } from "./auth/member-access";
import { REVIEWER_COOKIE, sessionSecret, verifySession } from "./auth/reviewer-session";
import { DEMO_PROFILE_ID } from "@/data/synthetic/dataset";
import { getEnv } from "./config/env";
import { getDataStatus, getRepository } from "./data";

/**
 * Current-profile resolution — the single place every member route and page gets its profile id.
 * There is no member sign-in yet: every request acts as the SYNTHETIC demo profile. To be replaced by
 * Supabase Auth (auth.uid() → profiles.auth_user_id) before any real data is allowed.
 * Fails closed on a production server with a real database (see auth/member-access.ts).
 */
export function getCurrentProfileId(): string {
  assertSharedDemoProfileAllowed();
  return DEMO_PROFILE_ID;
}

/** For Server Components: marks the render as request-time, then returns the repository. */
export async function loadPageData() {
  await connection();
  const profileId = getCurrentProfileId(); // identity first: fails closed before any data access
  const [repo, status] = await Promise.all([getRepository(), getDataStatus()]);
  return { repo, status, env: getEnv(), profileId };
}

/**
 * The signed-in (SIMULATED) reviewer, or null. Requires BOTH a valid signed reviewer session cookie
 * AND a profile whose role is "reviewer" — proxy.ts is only an optimistic first check.
 */
export async function getReviewer(repo: { getProfile(id: string): Promise<import("@/lib/domain").Profile | null> }) {
  const token = (await cookies()).get(REVIEWER_COOKIE)?.value;
  const session = await verifySession(token, sessionSecret());
  if (!session) return null;
  const p = await repo.getProfile(session.sub);
  return p && p.role === "reviewer" ? p : null;
}
