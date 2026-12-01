import { connection } from "next/server";
import { cache } from "react";
import { DEMO_PROFILE_ID } from "@/data/synthetic/dataset";
import { getRepository } from "../data";
import type { HealthRepository } from "../data/repository";
import { MemberAccessNotConfiguredError } from "./member-access";
import { authMode } from "./mode";
import { createSupabaseServerClient } from "./supabase";

/**
 * Phase 1 identity resolution — the ONLY place a member request learns whose data it may touch.
 * The profile always comes from the server-side session, never from anything the client sends.
 */

export type Identity =
  | { kind: "demo"; profileId: string }
  | { kind: "shared"; profileId: string }
  | { kind: "user"; profileId: string; authUserId: string; email: string | null };

export class UnauthenticatedError extends Error {
  readonly code = "unauthenticated";
  readonly userMessage = "Please sign in to continue.";
  constructor() {
    super("No signed-in user.");
    this.name = "UnauthenticatedError";
  }
}

/**
 * A signed-in user whose data store isn't the real database (e.g. DATA_MODE=auto fell back to seed
 * data during an outage). Fail closed: never show synthetic or anyone else's records as theirs.
 */
export class DataUnavailableError extends Error {
  readonly code = "data_unavailable";
  readonly userMessage = "Your health data is unavailable right now. Please try again shortly.";
  constructor() {
    super("Authenticated request without a database repository.");
    this.name = "DataUnavailableError";
  }
}

export interface IdentityDeps {
  mode: ReturnType<typeof authMode>;
  /** Validates the session with the Auth server. */
  getUser: () => Promise<{ id: string; email: string | null; name: string | null } | null>;
  repo: () => Promise<Pick<HealthRepository, "mode" | "findOrCreateProfileForAuthUser">>;
}

/** The pure core of identity resolution (dependencies injected so it can be tested directly). */
export async function resolveIdentityWith(deps: IdentityDeps): Promise<Identity | null> {
  if (deps.mode === "demo") return { kind: "demo", profileId: DEMO_PROFILE_ID };
  if (deps.mode === "shared_profile") return { kind: "shared", profileId: DEMO_PROFILE_ID };
  if (deps.mode === "misconfigured") throw new MemberAccessNotConfiguredError();
  const user = await deps.getUser();
  if (!user) return null;
  const repo = await deps.repo();
  if (repo.mode !== "database") throw new DataUnavailableError();
  const profile = await repo.findOrCreateProfileForAuthUser({ authUserId: user.id, email: user.email, name: user.name });
  return { kind: "user", profileId: profile.id, authUserId: user.id, email: user.email };
}

/** Resolves the current identity once per request. Returns null only when no user is signed in. */
export const resolveIdentity = cache(async (): Promise<Identity | null> =>
  resolveIdentityWith({
    mode: authMode(),
    getUser: async () => {
      // The session is per request (and supabase-js reads the clock): never part of a prerender.
      await connection();
      const supabase = await createSupabaseServerClient();
      // getUser() validates the session with the Auth server (getSession() alone would trust the cookie).
      const { data, error } = await supabase.auth.getUser();
      if (error || !data.user) return null;
      const meta = data.user.user_metadata as { full_name?: string; name?: string } | undefined;
      return { id: data.user.id, email: data.user.email ?? null, name: meta?.full_name ?? meta?.name ?? null };
    },
    repo: getRepository,
  }),
);

export async function requireIdentity(): Promise<Identity> {
  const identity = await resolveIdentity();
  if (!identity) throw new UnauthenticatedError();
  return identity;
}

/** For API routes: the authenticated profile id, or a typed error mapped to 401/503 by errorResponse. */
export async function requireProfileId(): Promise<string> {
  return (await requireIdentity()).profileId;
}
