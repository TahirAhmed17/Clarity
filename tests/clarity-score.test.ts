import { describe, expect, it } from "vitest";
import { DEMO_PROFILE_ID, generateWearableSeries } from "@/data/synthetic/dataset";
import type { ActionHistoryEntry, Biomarker } from "@/lib/domain";
import { activeDays, calculateClarityScore, labCredit, METHODOLOGY_VERSION, scoreTrend, type ScoreInput } from "@/server/score/clarity-score";
import { loadSnapshot } from "@/server/insights/snapshot";
import { SeedRepository } from "@/server/data/seed-repository";

let n = 0;
const bm = (code: string, value: number, low: number | null, high: number | null, over: Partial<Biomarker> = {}): Biomarker => ({
  id: `b-${++n}`,
  profileId: DEMO_PROFILE_ID,
  documentId: null,
  code,
  nameAsReported: code,
  valueNumeric: value,
  valueText: String(value),
  unitAsReported: { HGB: "g/L", ALT: "U/L", AST: "U/L", LDL: "mmol/L", HDL: "mmol/L", HBA1C: "mmol/mol", VITD25OH: "nmol/L", HSCRP: "mg/L", TSH: "mIU/L", CREATININE: "umol/L" }[code] ?? "U/L",
  refLow: low,
  refHigh: high,
  refText: low !== null && high !== null ? `${low} - ${high}` : high !== null ? `< ${high}` : `> ${low}`,
  flagAsReported: null,
  observedOn: "2026-11-20",
  source: "extracted",
  confidence: 1,
  pageNumber: 1,
  ...over,
});

/** Synthetic: every lab domain has ≥2 results, all within range. */
const healthyLabs = () => [
  bm("HGB", 140, 120, 160),
  bm("ALT", 20, 7, 35),
  bm("TSH", 2, 0.4, 4),
  bm("LDL", 2.5, null, 3),
  bm("HBA1C", 36, 20, 41),
  bm("VITD25OH", 80, 50, 175),
  bm("HSCRP", 1, null, 3),
];
const done = (on: string, outcome: "completed" | "skipped" = "completed"): Pick<ActionHistoryEntry, "outcome" | "createdAt" | "actionTitle"> => ({ outcome, createdAt: `${on}T10:00:00Z`, actionTitle: "A step" });
const ASOF = "2026-11-27";

describe("Clarity Score (experimental, deterministic)", () => {
  it("is deterministic: identical input and date give an identical result and snapshot id", () => {
    const input: ScoreInput = { biomarkers: healthyLabs(), wearables: generateWearableSeries(DEMO_PROFILE_ID, "2026-11-26"), history: [done("2026-11-25"), done("2026-11-26"), done("2026-11-24", "skipped")] };
    const a = calculateClarityScore(input, ASOF);
    const b = calculateClarityScore(structuredClone(input), ASOF);
    expect(b).toEqual(a);
    expect(a.sourceSnapshotId).toMatch(/^snap-[0-9a-f]{8}$/);
    expect(calculateClarityScore({ ...input, history: [] }, ASOF).sourceSnapshotId).not.toBe(a.sourceSnapshotId);
  });

  it("missing domains are left out, not counted as zero or as perfect", () => {
    const labsOnly = calculateClarityScore({ biomarkers: [...healthyLabs(), bm("HDL", 0.9, 1.2, null)], wearables: [], history: [] }, ASOF);
    const sleep = labsOnly.domains.find((d) => d.id === "sleep_recovery")!;
    const lifestyle = labsOnly.domains.find((d) => d.id === "lifestyle")!;
    expect([sleep.status, sleep.score, lifestyle.status, lifestyle.score]).toEqual(["insufficient_data", null, "insufficient_data", null]);
    // Composite = weighted mean of ONLY the scored lab domains (25·m + 25·o + 15·c) / 65.
    const m = labsOnly.domains.find((d) => d.id === "metabolic")!.score!;
    const o = labsOnly.domains.find((d) => d.id === "organ_systems")!.score!;
    const c = labsOnly.domains.find((d) => d.id === "clinical")!.score!;
    expect(m).toBeLessThan(100); // HDL below range lowers the metabolic domain
    expect(labsOnly.score).toBe(Math.round((25 * m + 25 * o + 15 * c) / 65));
    expect(labsOnly.coverage).toMatchObject({ availableDomains: 3, totalDomains: 5, weightCovered: 0.65, confidence: "moderate" });
    expect(labsOnly.coverage.missingInputs.join(" ")).toMatch(/Sleep.*Plan follow-through/);
  });

  it("returns an insufficient-data state instead of a number when there is too little", () => {
    const r = calculateClarityScore({ biomarkers: [bm("HGB", 140, 120, 160)], wearables: [], history: [done("2026-11-26")] }, ASOF);
    expect(r.status).toBe("insufficient_data");
    expect(r.score).toBeNull();
    expect(r.coverage.confidence).toBe("low");
    // Wearables and plan alone never produce a score: at least one lab domain is required.
    const noLabs = calculateClarityScore({ biomarkers: [], wearables: generateWearableSeries(DEMO_PROFILE_ID, "2026-11-26"), history: [done("2026-11-25"), done("2026-11-26"), done("2026-11-24")] }, ASOF);
    expect(noLabs.score).toBeNull();
  });

  it("flagged results stay listed with value, unit, range and previous value, even under a high score", () => {
    const earlier = bm("FERRITIN", 24, 15, 150, { nameAsReported: "Ferritin", unitAsReported: "ug/L", observedOn: "2026-04-08" });
    const latest = bm("FERRITIN", 13, 15, 150, { nameAsReported: "Ferritin", unitAsReported: "ug/L" });
    const r = calculateClarityScore({ biomarkers: [...healthyLabs(), bm("HGB", 150, 120, 160, { observedOn: "2026-11-21" }), earlier, latest], wearables: [], history: [] }, ASOF);
    expect(r.score).toBeGreaterThanOrEqual(80);
    expect(r.flagged).toEqual([
      expect.objectContaining({ name: "Ferritin", valueText: "13", unit: "ug/L", refText: "15 - 150", status: "below", previous: { valueText: "24", observedOn: "2026-04-08" } }),
    ]);
  });

  it("preserves the methodology version on the score and the trend", () => {
    const input: ScoreInput = { biomarkers: healthyLabs(), wearables: [], history: [] };
    expect(calculateClarityScore(input, ASOF).methodologyVersion).toBe(METHODOLOGY_VERSION);
    expect(scoreTrend(input, ASOF).methodologyVersion).toBe(METHODOLOGY_VERSION);
    expect(METHODOLOGY_VERSION).toMatch(/experimental/);
  });

  it("handles stale and invalid data: old labs and implausible values excluded, old wearables marked stale", () => {
    const r = calculateClarityScore(
      {
        biomarkers: [
          ...healthyLabs(),
          bm("AST", 25, 8, 33, { observedOn: "2024-01-01" }), // > 365 days old
          bm("ALT", 20000000, 7, 35, { id: "bad", observedOn: "2026-11-21" }), // implausible
          bm("TSH", 2, 0.4, 4, { observedOn: null }), // undated
        ],
        wearables: generateWearableSeries(DEMO_PROFILE_ID, "2026-10-20"),
        history: [],
      },
      ASOF,
    );
    expect(r.coverage.excludedInputs.join(" | ")).toMatch(/older than 365 days.*/);
    expect(r.coverage.excludedInputs.join(" | ")).toMatch(/looks implausible/);
    expect(r.coverage.excludedInputs.join(" | ")).toMatch(/without a collection date/);
    const sleep = r.domains.find((d) => d.id === "sleep_recovery")!;
    expect(sleep.status).toBe("stale");
    expect(sleep.score).toBeNull();
  });

  it("scores sleep against the 7-hour guidance and never scores HRV or steps", () => {
    const r = calculateClarityScore({ biomarkers: healthyLabs(), wearables: generateWearableSeries(DEMO_PROFILE_ID, "2026-11-26"), history: [] }, ASOF);
    const sleep = r.domains.find((d) => d.id === "sleep_recovery")!;
    expect(sleep.status).toBe("scored");
    expect(sleep.inputs.map((i) => i.label)).toEqual(expect.arrayContaining(["Heart rate variability (shown, not scored)"]));
    const activity = r.domains.find((d) => d.id === "activity")!;
    expect([activity.status, activity.weight, activity.score]).toEqual(["not_scored", 0, null]);
  });

  it("gives partial credit just outside the range and none further out", () => {
    expect(labCredit(36, 7, 35)).toBe(0.5);
    expect(labCredit(60, 7, 35)).toBe(0);
    expect(labCredit(20, 7, 35)).toBe(1);
    expect(labCredit(20, null, null)).toBeNull();
  });

  it("trend is honest: insufficient when data only exists from today; labelled as recalculated otherwise", () => {
    const today = scoreTrend({ biomarkers: healthyLabs().map((b) => ({ ...b, observedOn: ASOF })), wearables: [], history: [] }, ASOF);
    expect(today.status).toBe("insufficient_history");
    expect(today.points.filter((p) => p.score !== null)).toHaveLength(1);
    const older = scoreTrend({ biomarkers: healthyLabs(), wearables: [], history: [] }, ASOF);
    expect(older.status).toBe("available");
    expect(older.note).toMatch(/Recalculated today .* aren't scores recorded at the time/);
  });

  it("counts active days without penalising rest days", () => {
    expect(activeDays([done("2026-11-27"), done("2026-11-27"), done("2026-11-24"), done("2026-11-26", "skipped"), done("2026-11-10")], ASOF)).toBe(2);
  });

  it("works on the synthetic seed profile through loadSnapshot", async () => {
    const snap = await loadSnapshot(new SeedRepository(), DEMO_PROFILE_ID);
    const r = calculateClarityScore(snap, ASOF);
    expect(r.status).toBe("available");
    expect(r.flagged.length).toBeGreaterThan(0);
    expect(r.flagged.every((f) => f.source.length > 0)).toBe(true);
  });
});
