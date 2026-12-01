import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { resolveIdentity, type Identity } from "./auth/identity";
import { REVIEWER_COOKIE, sessionSecret, verifySession } from "./auth/reviewer-session";
import { getEnv } from "./config/env";
import { getDataStatus, getRepository } from "./data";

export { requireProfileId } from "./auth/identity";

/**
 * For Server Components under /app: marks the render as request-time and resolves the identity FIRST
 * (before any data access). In real-user mode it sends signed-out visitors to sign-in, and first-time
 * users to onboarding until they finish or skip it.
 */
export async function loadPageData(options: { allowIncompleteOnboarding?: boolean } = {}) {
  await connection();
  const identity: Identity | null = await resolveIdentity();
  if (!identity) redirect("/sign-in");
  const [repo, status] = await Promise.all([getRepository(), getDataStatus()]);
  if (identity.kind === "user" && !options.allowIncompleteOnboarding) {
    const onboarding = await repo.getOnboarding(identity.profileId);
    if (onboarding.status === "not_started") redirect("/onboarding");
  }
  return { repo, status, env: getEnv(), profileId: identity.profileId, identity };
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
