import { describe, expect, it } from "vitest";
import { DEMO_PROFILE_ID, DEMO_REVIEWER_ID } from "@/data/synthetic/dataset";
import { MemberAccessNotConfiguredError, assertSharedDemoProfileAllowed, sharedDemoProfileAllowed } from "@/server/auth/member-access";
import { SeedRepository } from "@/server/data/seed-repository";
import { errorResponse } from "@/server/http";
import { buildDoctorSummary } from "@/server/summary/doctor-summary";

describe("M4.4 member access guard (no member sign-in yet)", () => {
  it("allows the shared synthetic profile in seed mode and in development, refuses a production database", () => {
    expect(sharedDemoProfileAllowed({ NODE_ENV: "production", DATA_MODE: "seed" })).toBe(true);
    expect(sharedDemoProfileAllowed({ NODE_ENV: "development", DATA_MODE: "database" })).toBe(true);
    expect(sharedDemoProfileAllowed({ NODE_ENV: "test" })).toBe(true);
    expect(sharedDemoProfileAllowed({ NODE_ENV: "production", DATA_MODE: "database" })).toBe(false);
    expect(sharedDemoProfileAllowed({ NODE_ENV: "production", DATA_MODE: "auto" })).toBe(false);
    expect(sharedDemoProfileAllowed({ NODE_ENV: "production" })).toBe(false);
    expect(sharedDemoProfileAllowed({ NODE_ENV: "production", DATA_MODE: "database", ALLOW_SHARED_DEMO_PROFILE: "true" })).toBe(true);
    expect(() => assertSharedDemoProfileAllowed({ NODE_ENV: "production", DATA_MODE: "database" })).toThrow(MemberAccessNotConfiguredError);
  });

  it("maps the refusal to a 503 with a safe message", async () => {
    const res = errorResponse(new MemberAccessNotConfiguredError(), "test");
    expect(res.status).toBe(503);
    expect((await res.json()).error.code).toBe("member_access_not_configured");
  });
});

describe("M4.3 doctor-ready summary", () => {
  it("contains only the requested profile's records, with self-reported and simulated items labelled", async () => {
    const repo = new SeedRepository();
    // A record on ANOTHER profile must never appear in the demo profile's summary.
    await repo.addBiomarkers(DEMO_REVIEWER_ID, [
      { documentId: null, code: "ALT", nameAsReported: "OTHER-PROFILE-ALT", valueNumeric: 99, valueText: "99", unitAsReported: "U/L", refLow: 7, refHigh: 35, refText: "7 - 35", flagAsReported: null, observedOn: "2026-11-01", source: "synthetic_seed", confidence: 1, pageNumber: null },
    ]);
    const s = await buildDoctorSummary(repo, DEMO_PROFILE_ID, "2026-11-27");
    expect(JSON.stringify(s)).not.toContain("OTHER-PROFILE-ALT");

    expect(s.preparedOn).toBe("2026-11-27");
    expect(s.profile.synthetic).toBe(true);
    expect(s.flagged.length).toBeGreaterThan(0);
    for (const f of s.flagged) {
      expect(f.result).toMatch(/\d/);
      expect(f.range.length).toBeGreaterThan(0);
      expect(f.source.length).toBeGreaterThan(0);
    }
    expect(s.symptoms.length).toBeGreaterThan(0);
    expect(s.sources.every((r) => r.url.startsWith("https://"))).toBe(true);
    expect(new Set(s.sources.map((r) => r.url)).size).toBe(s.sources.length);
  });

  it("shows the plan and the simulated review status once they exist", async () => {
    const repo = new SeedRepository();
    const { generatePlan } = await import("@/server/recommendations/service");
    const { suggestSupplements } = await import("@/server/supplements/service");
    await generatePlan(repo, DEMO_PROFILE_ID, "2026-11-27");
    const [first] = await suggestSupplements(repo, DEMO_PROFILE_ID);
    await repo.reviewSuggestion(first.id, DEMO_REVIEWER_ID, { status: "approved", reviewerDose: "SAMPLE dose", reviewerNote: null });
    const s = await buildDoctorSummary(repo, DEMO_PROFILE_ID, "2026-11-27");
    expect(s.plan?.actions[0]).toMatchObject({ primary: true });
    expect(s.reviews.find((r) => r.status === "approved")).toMatchObject({ dose: "SAMPLE dose", simulated: true });
    expect(s.sources.length).toBeGreaterThan(0);
  });
});
