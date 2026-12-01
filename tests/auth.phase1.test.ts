import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { DEMO_PROFILE_ID } from "@/data/synthetic/dataset";
import { DataUnavailableError, resolveIdentityWith, UnauthenticatedError } from "@/server/auth/identity";
import { MemberAccessNotConfiguredError } from "@/server/auth/member-access";
import { resolveAuthMode, safeNext } from "@/server/auth/mode";
import { DrizzleRepository } from "@/server/data/drizzle-repository";
import { SeedRepository } from "@/server/data/seed-repository";
import { createMigratedPglite, resetDatabase } from "@/server/db/pglite";
import { seedDatabase } from "@/server/db/seed";
import { errorResponse } from "@/server/http";

const SUPA = { SUPABASE_URL: "https://example.supabase.co", SUPABASE_ANON_KEY: "anon" };

describe("auth mode: demo vs real users, and production fails closed", () => {
  it("resolves the identity model from configuration", () => {
    expect(resolveAuthMode({ DATA_MODE: "seed", ...SUPA })).toBe("demo"); // seed never needs a login
    expect(resolveAuthMode({ NODE_ENV: "production", DATA_MODE: "seed" })).toBe("demo"); // synthetic in-memory only
    expect(resolveAuthMode({ NODE_ENV: "production", DATA_MODE: "database", ...SUPA })).toBe("supabase");
    expect(resolveAuthMode({ NODE_ENV: "development", DATA_MODE: "auto", ...SUPA })).toBe("supabase");
    expect(resolveAuthMode({ NODE_ENV: "development", DATA_MODE: "database" })).toBe("shared_profile"); // local legacy
    expect(resolveAuthMode({ NODE_ENV: "production", DATA_MODE: "database" })).toBe("misconfigured");
    expect(resolveAuthMode({ NODE_ENV: "production" })).toBe("misconfigured");
    expect(resolveAuthMode({ NODE_ENV: "production", DATA_MODE: "database", ALLOW_SHARED_DEMO_PROFILE: "true" })).toBe("shared_profile");
    expect(resolveAuthMode({ NODE_ENV: "production", DATA_MODE: "database", SUPABASE_URL: "https://x.supabase.co" })).toBe("misconfigured"); // half-configured
  });

  it("only allows same-site destinations inside the app after sign-in (no open redirects)", () => {
    expect(safeNext("/app/plan")).toBe("/app/plan");
    expect(safeNext("/app?q=hi")).toBe("/app?q=hi");
    expect(safeNext("/onboarding")).toBe("/onboarding");
    expect(safeNext("/reset-password")).toBe("/reset-password");
    for (const bad of ["https://evil.example/app", "//evil.example/app", "/\\evil.example", "/doctor", "/api/profile/data", "javascript:alert(1)", "", null, undefined, "/app\r\nSet-Cookie: x"]) {
      expect(safeNext(bad as string)).toBe("/app");
    }
  });
});

describe("identity resolution (server-side, never from the client)", () => {
  const user = { id: "11111111-1111-4111-8111-111111111111", email: "a@example.test", name: "Ada" };

  it("demo and shared modes use the synthetic demo profile; misconfigured production throws", async () => {
    const never = async () => {
      throw new Error("must not be called");
    };
    expect(await resolveIdentityWith({ mode: "demo", getUser: never, repo: never })).toEqual({ kind: "demo", profileId: DEMO_PROFILE_ID });
    expect(await resolveIdentityWith({ mode: "shared_profile", getUser: never, repo: never })).toEqual({ kind: "shared", profileId: DEMO_PROFILE_ID });
    await expect(resolveIdentityWith({ mode: "misconfigured", getUser: never, repo: never })).rejects.toBeInstanceOf(MemberAccessNotConfiguredError);
  });

  it("no session (signed out, expired or invalid) resolves to no identity, which APIs turn into 401", async () => {
    expect(await resolveIdentityWith({ mode: "supabase", getUser: async () => null, repo: async () => new SeedRepository() })).toBeNull();
    const res = errorResponse(new UnauthenticatedError(), "test");
    expect(res.status).toBe(401);
    expect((await res.json()).error.code).toBe("unauthenticated");
  });

  it("a signed-in user is NEVER given seed data (e.g. a database outage) — fail closed with 503", async () => {
    await expect(resolveIdentityWith({ mode: "supabase", getUser: async () => user, repo: async () => new SeedRepository() })).rejects.toBeInstanceOf(DataUnavailableError);
    expect(errorResponse(new DataUnavailableError(), "test").status).toBe(503);
  });
});

describe("profiles, onboarding and RLS on real Postgres (PGlite + migrations)", () => {
  let pg: Awaited<ReturnType<typeof createMigratedPglite>>;
  let repo: DrizzleRepository;
  beforeAll(async () => {
    pg = await createMigratedPglite();
  });
  afterAll(async () => pg.client.close());
  beforeEach(async () => {
    await resetDatabase(pg.client);
    await seedDatabase(pg.db);
    repo = new DrizzleRepository(pg.db);
  });

  const A = { authUserId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", email: "a@example.test", name: "Ada" };
  const B = { authUserId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", email: "b@example.test", name: null };

  it("creates one real (non-synthetic) member profile per auth user, idempotently and under concurrency", async () => {
    const first = await repo.findOrCreateProfileForAuthUser(A);
    expect(first).toMatchObject({ displayName: "Ada", role: "member", isSynthetic: false, goals: [] });
    const again = await repo.findOrCreateProfileForAuthUser(A);
    expect(again.id).toBe(first.id);
    const many = await Promise.all(Array.from({ length: 5 }, () => repo.findOrCreateProfileForAuthUser(B)));
    expect(new Set(many.map((p) => p.id)).size).toBe(1);
    expect(many[0].displayName).toBe("b"); // email prefix when no provider name
    const { rows } = await pg.client.query<{ n: number }>(`select count(*)::int as n from profiles where auth_user_id = '${B.authUserId}'`);
    expect(rows[0].n).toBe(1);
  });

  it("onboarding starts not started, and completed/skipped persist across sessions (database, not the browser)", async () => {
    const p = await repo.findOrCreateProfileForAuthUser(A);
    expect(await repo.getOnboarding(p.id)).toEqual({ status: "not_started", at: null });
    await repo.setOnboarding(p.id, "skipped");
    expect((await new DrizzleRepository(pg.db).getOnboarding(p.id)).status).toBe("skipped");
    await repo.updateProfile(p.id, { displayName: "Ada L.", birthYear: 1990, goals: ["Sleep more consistently"] });
    await repo.setOnboarding(p.id, "completed");
    const fresh = new DrizzleRepository(pg.db);
    expect((await fresh.getOnboarding(p.id)).status).toBe("completed");
    expect(await fresh.getProfile(p.id)).toMatchObject({ displayName: "Ada L.", birthYear: 1990, goals: ["Sleep more consistently"] });
    // Food preferences stored alongside are untouched by onboarding writes (jsonb merge).
    await fresh.setFoodPreferences(p.id, { pattern: "vegan", exclusions: [], dislikes: [] });
    await fresh.setOnboarding(p.id, "completed");
    expect((await fresh.getFoodPreferences(p.id)).pattern).toBe("vegan");
  });

  it("RLS: user A can't read, update, delete or create user B's records in any health table", async () => {
    const a = await repo.findOrCreateProfileForAuthUser(A);
    const b = await repo.findOrCreateProfileForAuthUser(B);
    // Give B one row in every user-owned table (as the server would).
    await pg.client.exec(`
      insert into documents (id, profile_id, kind, original_filename, mime_type, size_bytes, sha256, status) values ('d0000000-0000-4000-8000-00000000000b', '${b.id}', 'blood_report_pdf', 'b.pdf', 'application/pdf', 1, 'hashb', 'processed');
      insert into biomarkers (profile_id, document_id, name_as_reported, value_text, source) values ('${b.id}', 'd0000000-0000-4000-8000-00000000000b', 'ALT', '20', 'extracted');
      insert into wearable_metrics (profile_id, metric_type, value, unit, aggregation, day, source_format) values ('${b.id}', 'steps', 1000, 'count', 'sum', '2026-11-01', 'apple_health_xml');
      insert into symptom_entries (profile_id, description, source) values ('${b.id}', 'B symptom', 'user_provided');
      insert into messages (profile_id, role, content) values ('${b.id}', 'user', 'B message');
      insert into action_history (profile_id, action_id, action_title, category, outcome) values ('${b.id}', 'x', 'B action', 'sleep', 'completed');
      insert into health_timeline_events (profile_id, kind, title) values ('${b.id}', 'goal_added', 'B goal');
      insert into meal_logs (profile_id, eaten_on, slot, description) values ('${b.id}', '2026-11-01', 'lunch', 'B meal');
      insert into supplement_suggestions (profile_id, catalogue_id, rationale) select '${b.id}', id, 'B' from supplement_catalogue limit 1;
      insert into event_requests (profile_id, event_id) select '${b.id}', id from events limit 1;
      insert into action_plans (profile_id, plan_date, primary_action, supporting_actions, rationale, generated_by) values ('${b.id}', '2026-11-01', '{}'::jsonb, '[]'::jsonb, 'B', 'test');
    `);
    const tables = ["documents", "biomarkers", "wearable_metrics", "symptom_entries", "messages", "action_history", "health_timeline_events", "meal_logs", "supplement_suggestions", "event_requests", "action_plans"];
    const asA = async (sql: string) => {
      await pg.client.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${A.authUserId}', false);`);
      try {
        return await pg.client.query<{ n: number }>(sql);
      } finally {
        await pg.client.exec("reset role;");
      }
    };
    for (const t of tables) {
      expect((await asA(`select count(*)::int as n from ${t} where profile_id = '${b.id}'`)).rows[0].n, `read ${t}`).toBe(0);
      expect((await asA(`delete from ${t} where profile_id = '${b.id}'`)).affectedRows ?? 0, `delete ${t}`).toBe(0);
    }
    for (const t of ["biomarkers", "symptom_entries", "messages", "meal_logs"]) {
      const col = t === "biomarkers" ? "value_text" : t === "messages" ? "content" : "description";
      expect((await asA(`update ${t} set ${col} = 'hacked' where profile_id = '${b.id}'`)).affectedRows ?? 0, `update ${t}`).toBe(0);
    }
    // B's rows are all still there.
    for (const t of tables) {
      const { rows } = await pg.client.query<{ n: number }>(`select count(*)::int as n from ${t} where profile_id = '${b.id}'`);
      expect(rows[0].n, `${t} intact`).toBe(1);
    }
    // A can't write a record into B's profile, or move their own record into B's.
    await expect(asA(`insert into symptom_entries (profile_id, description, source) values ('${b.id}', 'x', 'user_provided')`)).rejects.toThrow(/row-level security/);
    await pg.client.exec(`insert into symptom_entries (profile_id, description, source) values ('${a.id}', 'A symptom', 'user_provided')`);
    await expect(asA(`update symptom_entries set profile_id = '${b.id}' where profile_id = '${a.id}'`)).rejects.toThrow(/row-level security/);
    // A sees only their own profile row.
    expect((await asA(`select count(*)::int as n from profiles`)).rows[0].n).toBe(1);
  });

  it("RLS hardening: members can't make themselves reviewers, re-point their profile, create profiles, or self-approve", async () => {
    const a = await repo.findOrCreateProfileForAuthUser(A);
    const exec = async (sql: string) => {
      await pg.client.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${A.authUserId}', false);`);
      try {
        return await pg.client.query(sql);
      } finally {
        await pg.client.exec("reset role;");
      }
    };
    await expect(exec(`update profiles set role = 'reviewer' where id = '${a.id}'`)).rejects.toThrow(/permission denied/);
    await expect(exec(`update profiles set auth_user_id = '${B.authUserId}' where id = '${a.id}'`)).rejects.toThrow(/permission denied/);
    await expect(exec(`update profiles set is_synthetic = true where id = '${a.id}'`)).rejects.toThrow(/permission denied/);
    await expect(exec(`insert into profiles (display_name) values ('x')`)).rejects.toThrow(/permission denied/);
    // Their own descriptive fields remain editable.
    await exec(`update profiles set display_name = 'Ada Lovelace' where id = '${a.id}'`);
    expect((await repo.getProfile(a.id))!.displayName).toBe("Ada Lovelace");
    // Suggestions: pending only, no review fields.
    await expect(exec(`insert into supplement_suggestions (profile_id, catalogue_id, rationale, status, reviewer_dose) select '${a.id}', id, 'x', 'approved', '1000 IU' from supplement_catalogue limit 1`)).rejects.toThrow(/row-level security/);
    await exec(`insert into supplement_suggestions (profile_id, catalogue_id, rationale) select '${a.id}', id, 'x' from supplement_catalogue limit 1`);
  });

  it("anonymous requests see no health data", async () => {
    const b = await repo.findOrCreateProfileForAuthUser(B);
    await pg.client.exec(`insert into symptom_entries (profile_id, description, source) values ('${b.id}', 'B', 'user_provided')`);
    await pg.client.exec(`set role anon; select set_config('request.jwt.claim.sub', '', false);`);
    try {
      for (const t of ["profiles", "symptom_entries", "biomarkers", "meal_logs"]) {
        const { rows } = await pg.client.query<{ n: number }>(`select count(*)::int as n from ${t}`);
        expect(rows[0].n, t).toBe(0);
      }
    } finally {
      await pg.client.exec("reset role;");
    }
  });
});
