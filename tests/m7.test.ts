import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DEMO_PROFILE_ID } from "@/data/synthetic/dataset";
import { SeedRepository } from "@/server/data/seed-repository";
import { ingestBloodReport } from "@/server/ingestion/service";
import { loadSnapshot } from "@/server/insights/snapshot";
import { ORGAN_AGE_STATUS } from "@/server/risk/organ-age";
import { assessRisk, NOT_COLLECTED, RISK_REGISTRY_VERSION, RISK_TOOLS } from "@/server/risk/registry";
import { buildTimeline } from "@/server/timeline/service";
import { buildDigitalTwin } from "@/server/twin/digital-twin";
import { allScenarioViews, exploreScenario, SCENARIOS } from "@/server/twin/scenarios";

const ASOF = "2026-11-29";

async function seeded(upload = false) {
  const repo = new SeedRepository();
  if (upload) await ingestBloodReport(DEMO_PROFILE_ID, { name: "r.pdf", type: "application/pdf", bytes: new Uint8Array(readFileSync("samples/synthetic-blood-report.pdf")) }, { repo, maxBytes: 10 * 1024 * 1024 });
  const snap = await loadSnapshot(repo, DEMO_PROFILE_ID);
  return { repo, snap };
}

describe("M7.1 validated risk tools: eligibility enforced, unsupported estimates withheld", () => {
  it("every tool is versioned, documented, and has a stated method status and oversight", () => {
    expect(RISK_REGISTRY_VERSION).toMatch(/^risk-registry-\d/);
    for (const t of RISK_TOOLS) {
      expect(t.doi).toMatch(/^10\./);
      expect(t.population.length).toBeGreaterThan(20);
      expect(t.inputs.length).toBeGreaterThan(3);
      expect(t.oversight.length).toBeGreaterThan(10);
      expect(["verified_and_licensed", "equations_not_verified", "licence_does_not_permit"]).toContain(t.methodStatus);
    }
  });

  it("the synthetic 30-year-old: outside SCORE2's age range, missing inputs everywhere, and never a number", async () => {
    const { snap } = await seeded(true);
    const r = assessRisk(snap.profile, snap.biomarkers, ASOF);
    for (const t of r.tools) {
      expect(t.estimate).toBeNull();
      expect(t.eligible).toBe(false);
    }
    const score2 = r.tools.find((t) => t.tool.id === "score2")!;
    expect(score2.reasons.join(" ")).toMatch(/Age 30 is outside the population it was built for \(40–69\)/);
    const qrisk = r.tools.find((t) => t.tool.id === "qrisk3")!;
    expect(qrisk.reasons.join(" ")).not.toMatch(/outside the population/); // 30 is within 25–84
    expect(qrisk.reasons.join(" ")).toMatch(/Licence|licensed engine/i);
    expect(qrisk.inputs.find((i) => i.key === "systolic_bp")!.status).toBe("not_collected");
    expect(qrisk.inputs.find((i) => i.key === "total_cholesterol")).toMatchObject({ status: "available", value: expect.stringMatching(/^5\.6 mmol\/L/) });
  });

  it("a missing birth year or missing labs are reported as such, not assumed", () => {
    const r = assessRisk({ birthYear: null, sexAtBirth: null }, [], ASOF);
    for (const t of r.tools) {
      expect(t.reasons[0]).toMatch(/Age is unknown/);
      expect(t.inputs.find((i) => i.key === "total_cholesterol")!.status).toBe("missing");
    }
    expect(r.factors).toEqual([]);
    expect(r.notCollected).toHaveLength(NOT_COLLECTED.length);
  });

  it("supported risk factors are listed with the lab's own range instead of an estimate", async () => {
    const { snap } = await seeded(true);
    const r = assessRisk(snap.profile, snap.biomarkers, ASOF);
    expect(r.factors.find((f) => f.name === "LDL Cholesterol")).toMatchObject({ value: "3.5 mmol/L", status: "above", refText: "< 3.0" });
    expect(r.note).toMatch(/No risk percentage is shown/);
    expect(JSON.stringify(r)).not.toMatch(/\d+(\.\d+)?\s*%\s*(risk|chance)/i);
  });
});

describe("M7.2 organ age: researched and withheld", () => {
  it("documents why no organ age is produced", () => {
    expect(ORGAN_AGE_STATUS.available).toBe(false);
    expect(ORGAN_AGE_STATUS.candidate.doi).toBe("10.1038/s41586-023-06802-1");
    expect(ORGAN_AGE_STATUS.candidate.requires).toMatch(/4,979 plasma proteins/);
    expect(ORGAN_AGE_STATUS.reason).toMatch(/Routine blood tests .* aren't inputs/);
  });
});

describe("M7.3 scenarios: adjustable assumptions, data used, uncertainty, no outcome prediction", () => {
  it("every option of every scenario discloses its assumption, data, uncertainty and causation note", async () => {
    const { repo, snap } = await seeded(true);
    const twin = buildDigitalTwin({ ...snap, plan: null, timeline: await buildTimeline(repo, DEMO_PROFILE_ID) }, ASOF);
    const sets = allScenarioViews(twin);
    expect(sets).toHaveLength(SCENARIOS.length);
    for (const set of sets) {
      expect(set.views).toHaveLength(set.parameter.options.length);
      for (const v of set.views) {
        expect(v.assumption).toMatch(/^Suppose /);
        expect(v.assumption).toContain(String(v.value));
        expect(v.dataUsed.length).toBeGreaterThan(0);
        expect(v.uncertainty.length).toBeGreaterThan(0);
        expect(v.causation).toMatch(/associations, not causes/);
        expect(v.notPredicted).toMatch(/doesn't predict/);
        const text = JSON.stringify({ a: v.assumption, s: v.size, w: v.watch });
        expect(text).not.toMatch(/would (drop|fall|rise|improve|reduce|increase|decrease|lower) (to|by)|will (drop|fall|rise|improve|lower)/i);
      }
    }
  });

  it("the size of the change is descriptive arithmetic about the behaviour, flagged when the data is old", async () => {
    const { repo, snap } = await seeded(true);
    const twin = buildDigitalTwin({ ...snap, plan: null, timeline: await buildTimeline(repo, DEMO_PROFILE_ID) }, ASOF);
    const sleep8 = exploreScenario(twin, "sleep-7h", 8)!;
    expect(sleep8.size).toMatch(/Your recorded average is \d+(\.\d)? h over 7 nights up to 2026-10-20 \(too old to describe the present\)/);
    expect(sleep8.size).toMatch(/about \d+ more minutes a night/);
    expect(exploreScenario(twin, "walk-3x", 5)!.size).toMatch(/^5 × 20 minutes is 100 minutes .* at least 150 minutes a week/);
    expect(exploreScenario(twin, "fibre-lunch", 2)!.size).toMatch(/^That's 2 of 7 lunches a week \(29%\)/);
    expect(exploreScenario(twin, "fibre-lunch", 2)!.dataUsed.join(" ")).toMatch(/LDL Cholesterol from r\.pdf \(2026-10-14\), record /);
    // An option that isn't offered falls back to the default rather than accepting any number.
    expect(exploreScenario(twin, "sleep-7h", 12)!.value).toBe(7);
  });
});
