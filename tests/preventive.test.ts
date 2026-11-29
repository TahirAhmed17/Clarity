import { describe, expect, it } from "vitest";
import { DEMO_PROFILE_ID } from "@/data/synthetic/dataset";
import type { Biomarker, SymptomEntry, WearableMetric } from "@/lib/domain";
import { assessBiologicalAge, PHENOAGE_INPUTS } from "@/server/preventive/biological-age";
import { CHANGE_METHOD_VERSION, detectChanges, wearableChanges } from "@/server/preventive/changes";
import { CAUSAL_PATTERN, correlate, CORRELATION_RULES, PAIRS, permutationP, ranks, spearman, statementFor } from "@/server/preventive/correlations";
import { SeedRepository } from "@/server/data/seed-repository";
import { loadSnapshot } from "@/server/insights/snapshot";

let n = 0;
const bm = (code: string, valueText: string, unit: string, refText: string | null, observedOn: string, over: Partial<Biomarker> = {}): Biomarker => {
  const v = Number(valueText);
  const [lo, hi] = refText?.includes("-") ? refText.split("-").map((x) => Number(x.trim())) : [null, refText?.startsWith("<") ? Number(refText.slice(1)) : null];
  return {
    id: `b${++n}`,
    profileId: DEMO_PROFILE_ID,
    documentId: null,
    code,
    nameAsReported: code,
    valueNumeric: Number.isFinite(v) ? v : null,
    valueText,
    unitAsReported: unit,
    refLow: refText?.startsWith(">") ? Number(refText.slice(1)) : lo,
    refHigh: hi,
    refText,
    flagAsReported: null,
    observedOn,
    source: "extracted",
    confidence: 1,
    pageNumber: null,
    ...over,
  };
};

const day = (start: string, i: number) => new Date(Date.parse(start) + i * 86_400_000).toISOString().slice(0, 10);
const series = (metric: WearableMetric["metricType"], aggregation: WearableMetric["aggregation"], start: string, values: number[], unit: WearableMetric["unit"] = "count"): WearableMetric[] =>
  values.map((value, i) => ({ id: `${metric}-${i}`, profileId: DEMO_PROFILE_ID, documentId: null, metricType: metric, value, unit, aggregation, day: day(start, i), sampleCount: 1, sourceFormat: "apple_health_xml", sourceName: "Synthetic" }));

const ASOF = "2026-11-29";

describe("M5.2 change detection", () => {
  const labs = [
    bm("FERRITIN", "24", "ug/L", "15 - 150", "2026-04-08"),
    bm("FERRITIN", "13", "ug/L", "15 - 150", "2026-10-14"),
    bm("CREATININE", "60", "umol/L", "45 - 90", "2026-04-08"),
    bm("CREATININE", "80", "umol/L", "45 - 90", "2026-10-14"),
    bm("HBA1C", "34", "mmol/mol", "20 - 41", "2026-04-08"),
    bm("HBA1C", "37", "mmol/mol", "20 - 41", "2026-10-14"),
    bm("LDL", "3.2", "mmol/L", "<3.0", "2026-04-08"),
    bm("LDL", "3.5", "mmol/L", "<3.0", "2026-10-14"),
    bm("UREA", "5", "mmol/L", "2.5 - 7.8", "2026-04-08"),
    bm("UREA", "30", "mg/dL", "15 - 45", "2026-10-14"),
    bm("TSH", "2.4", "mIU/L", "0.4 - 4.0", "2026-10-14"),
    bm("AST", "25", "U/L", "8 - 33", "2024-01-10"),
    bm("AST", "27", "U/L", "8 - 33", "2024-06-10"),
  ];
  const byCode = (code: string) => detectChanges({ biomarkers: labs, wearables: [], symptoms: [] }, ASOF).labs.find((l) => l.code === code)!;

  it("flags a move across the lab's range, and classifies the size of other moves against the lab range", () => {
    expect(byCode("FERRITIN")).toMatchObject({ kind: "crossed_range", from: { valueText: "24" }, to: { valueText: "13" } });
    expect(byCode("CREATININE").kind).toBe("notable"); // 20 of a 45-wide range = 44%
    expect(byCode("CREATININE").basis).toMatch(/44% of the lab's range width/);
    expect(byCode("HBA1C").kind).toBe("small"); // 3 of 21 = 14%
    expect(byCode("HBA1C").summary).toMatch(/variation alone can move/);
    expect(byCode("LDL").kind).toBe("small"); // one-sided: 0.3 of 3.0 = 10%
  });

  it("never judges a change across different units, and handles single results and stale data", () => {
    expect(byCode("UREA").kind).toBe("not_comparable");
    expect(byCode("TSH")).toMatchObject({ kind: "single_measurement", from: null });
    expect(byCode("AST").stale).toBe(true);
    expect(byCode("FERRITIN").stale).toBe(false);
  });

  it("wearables: notable only beyond the person's own day-to-day spread; stale and sparse data say so", () => {
    const steady = [5000, 5200, 4900, 5100, 5050, 4950, 5000];
    const jump = series("steps", "sum", "2026-11-15", [...steady, 9000, 9100, 8900, 9050, 9000, 8950, 9100]);
    const flat = series("resting_heart_rate", "avg", "2026-11-15", [62, 63, 61, 62, 64, 62, 63, 62, 63, 62, 61, 63, 62, 64], "bpm");
    const out = wearableChanges([...jump, ...flat], ASOF);
    expect(out.find((w) => w.metric === "steps")).toMatchObject({ kind: "notable", recent: { days: 7 }, previous: { days: 7 } });
    expect(out.find((w) => w.metric === "resting_heart_rate")!.kind).toBe("small");
    expect(out.find((w) => w.metric === "sleep_asleep")!.kind).toBe("insufficient_data");

    const old = wearableChanges(series("steps", "sum", "2026-09-01", [...steady, ...steady]), ASOF);
    expect(old.find((w) => w.metric === "steps")!.kind).toBe("stale");
    const sparse = wearableChanges(series("steps", "sum", "2026-11-20", [5000, 5000, 5000, 5000, 5000, 5000, 5000, 5000, 5000, 5000]), ASOF);
    expect(sparse.find((w) => w.metric === "steps")!.kind).toBe("insufficient_data");
  });

  it("lists symptoms and goal changes as things the person told Clarity, and is deterministic", () => {
    const symptoms: SymptomEntry[] = [{ id: "s1", profileId: DEMO_PROFILE_ID, description: "Afternoon tiredness", severity: 3, startedOn: "2026-08-01", resolvedOn: null, tags: [], source: "user_provided", createdAt: "2026-08-01T00:00:00Z" }];
    const notes = [{ kind: "goal_added", title: "Goal added", detail: { summary: "Sleep more" }, occurredAt: "2026-11-02T10:00:00Z" }];
    const a = detectChanges({ biomarkers: labs, wearables: [], symptoms, notes }, ASOF);
    expect(a.events).toEqual([
      { kind: "goal_or_routine", on: "2026-11-02", title: "Goal added: Sleep more", source: "You told us" },
      { kind: "symptom", on: "2026-08-01", title: "Noted: Afternoon tiredness", source: "You told us" },
    ]);
    expect(detectChanges({ biomarkers: labs, wearables: [], symptoms, notes }, ASOF)).toEqual(a);
    expect(a.methodVersion).toBe(CHANGE_METHOD_VERSION);
  });
});

describe("M5.3 correlations (association only)", () => {
  it("ranks ties by their average and computes Spearman correctly", () => {
    expect(ranks([10, 20, 20, 30])).toEqual([1, 2.5, 2.5, 4]);
    expect(spearman([1, 2, 3, 4, 5], [5, 6, 7, 8, 9])).toBeCloseTo(1);
    expect(spearman([1, 2, 3, 4, 5], [9, 8, 7, 6, 5])).toBeCloseTo(-1);
    expect(spearman([1, 2], [1, 2])).toBeNull();
  });

  it("finds a strong next-day pattern, aligned by date, and reports it without causal language", () => {
    const sleepMin = [360, 420, 380, 450, 400, 470, 390, 430, 410, 460, 370, 440, 400, 480, 365, 455, 395, 425, 415, 445];
    const sleep = series("sleep_asleep", "sum", "2026-11-01", sleepMin, "min");
    // Resting HR the NEXT day falls as sleep rises (synthetic, deterministic).
    const rhr = series("resting_heart_rate", "avg", "2026-11-02", sleepMin.map((m, i) => Math.round(80 - m / 20 + (i % 3) * 0.2)), "bpm");
    const report = correlate([...sleep, ...rhr], ASOF);
    const r = report.results.find((x) => x.id === "sleep-next-rhr")!;
    expect(r.n).toBe(20);
    expect(r.status).toBe("candidate");
    expect(r.rho!).toBeLessThan(-0.9);
    expect(r.pAdjusted!).toBeLessThan(CORRELATION_RULES.alpha);
    expect(r.statement).toMatch(/nights with more sleep tended to come with lower next-day resting heart rate/);
    expect(r.statement).toMatch(/not evidence that one causes the other/);
    // The only "cause" word allowed is in the explicit disclaimer.
    expect(r.statement.replace("not evidence that one causes the other", "")).not.toMatch(CAUSAL_PATTERN);
    // Same-day alignment would pair different values: the lag is respected.
    expect(r.lagDays).toBe(1);
  });

  it("reports no clear relationship for unrelated data, and insufficient data below the minimum", () => {
    const steps = series("steps", "sum", "2026-11-01", [5200, 8100, 6000, 9900, 4300, 7700, 5600, 8800, 6400, 5100, 9300, 4700, 7200, 6100, 8400, 5900]);
    const rhr = series("resting_heart_rate", "avg", "2026-11-01", [63, 62, 66, 63, 61, 65, 64, 62, 63, 66, 62, 64, 61, 65, 63, 62], "bpm");
    const r = correlate([...steps, ...rhr], ASOF).results.find((x) => x.id === "steps-same-rhr")!;
    expect(r.status).toBe("no_clear_relationship");
    const few = correlate(series("steps", "sum", "2026-11-01", [1, 2, 3, 4, 5]), ASOF).results.find((x) => x.id === "steps-same-sleep")!;
    expect(few).toMatchObject({ status: "insufficient_data", rho: null });
  });

  it("is deterministic (seeded permutations) and never uses causal wording in any template", () => {
    const x = [1, 3, 2, 5, 4, 7, 6, 9, 8, 10, 12, 11, 14, 13];
    const y = [2, 1, 4, 3, 6, 5, 8, 7, 10, 9, 11, 13, 12, 14];
    const rho = spearman(x, y)!;
    expect(permutationP(x, y, rho)).toBe(permutationP(x, y, rho));
    for (const def of PAIRS) {
      for (const status of ["candidate", "no_clear_relationship", "insufficient_data"] as const) {
        for (const rhoV of [0.6, -0.6]) {
          const s = statementFor(def, { status, rho: rhoV, n: 20, period: { from: "2026-11-01", to: "2026-11-20" } });
          expect(s.replace("not evidence that one causes the other", "")).not.toMatch(CAUSAL_PATTERN);
        }
      }
    }
  });
});

describe("M5.4 biological age (eligibility only, estimate withheld)", () => {
  const panel = (date: string, over: Record<string, string> = {}) =>
    [
      ["ALBUMIN", "44", "g/L"],
      ["CREATININE", "74", "umol/L"],
      ["GLUCOSE_FASTING", "5.1", "mmol/L"],
      ["HSCRP", "1.2", "mg/L"],
      ["LYMPH_PCT", "30", "%"],
      ["MCV", "90", "fL"],
      ["RDW", "13", "%"],
      ["ALP", "70", "U/L"],
      ["WBC", "6", "10^9/L"],
    ].map(([code, v, unit]) => bm(code, over[code] ?? v, unit, null, date));

  it("on the synthetic demo profile: not eligible, lists exactly what's missing, never a number", async () => {
    const snap = await loadSnapshot(new SeedRepository(), DEMO_PROFILE_ID);
    const r = assessBiologicalAge(snap.biomarkers, snap.profile.birthYear, ASOF);
    expect(r.status).toBe("not_eligible");
    expect(r.estimate).toBeNull();
    expect(r.reasons[0]).toMatch(/Missing \d of 9 required markers: .*Albumin/);
    expect(r.inputs).toHaveLength(PHENOAGE_INPUTS.length);
  });

  it("a complete single-draw panel in the validated age range is eligible, but the estimate is still withheld", () => {
    const r = assessBiologicalAge(panel("2026-11-01"), 1980, ASOF);
    expect(r).toMatchObject({ status: "eligible_estimate_withheld", estimate: null, drawDate: "2026-11-01", age: { years: 46 } });
    expect(r.reasons.join(" ")).toMatch(/doesn't show a number yet/);
  });

  it("enforces a single blood draw, the validated age range, CRP above zero and a known birth year", () => {
    const mixed = [...panel("2026-11-01").filter((b) => b.code !== "RDW"), bm("RDW", "13", "%", null, "2026-06-01")];
    expect(assessBiologicalAge(mixed, 1980, ASOF).reasons.join(" ")).toMatch(/2 different dates/);
    expect(assessBiologicalAge(panel("2026-11-01"), 1940, ASOF).reasons.join(" ")).toMatch(/outside the validated range \(20–84\)/);
    expect(assessBiologicalAge(panel("2026-11-01", { HSCRP: "0" }), 1980, ASOF).reasons.join(" ")).toMatch(/CRP must be above zero/);
    expect(assessBiologicalAge(panel("2026-11-01"), null, ASOF).reasons.join(" ")).toMatch(/birth year/);
    for (const r of [assessBiologicalAge(mixed, 1980, ASOF), assessBiologicalAge(panel("2026-11-01"), 1940, ASOF)]) expect(r.status).toBe("not_eligible");
  });
});

describe("M5.5 preventive view", () => {
  it("prioritises at most five insights, keeps provenance, lists what's missing, and never shows a biological age", async () => {
    const { readFileSync } = await import("node:fs");
    const { ingestBloodReport } = await import("@/server/ingestion/service");
    const { buildPreventiveView } = await import("@/server/preventive/dashboard");
    const repo = new SeedRepository();
    await ingestBloodReport(DEMO_PROFILE_ID, { name: "r.pdf", type: "application/pdf", bytes: new Uint8Array(readFileSync("samples/synthetic-blood-report.pdf")) }, { repo, maxBytes: 10 * 1024 * 1024 });
    const snap = await loadSnapshot(repo, DEMO_PROFILE_ID);
    const v = buildPreventiveView(snap, await repo.listTimelineNotes(DEMO_PROFILE_ID), ASOF);

    expect(v.top.length).toBeGreaterThan(0);
    expect(v.top.length).toBeLessThanOrEqual(5);
    expect(v.top[0]).toMatchObject({ kind: "lab_crossed", provenance: "calculated" }); // ranges crossed come first
    expect(v.top.map((t) => t.title).join(" ")).toMatch(/Ferritin: 13 ug\/L/);
    expect(v.biologicalAge.estimate).toBeNull();
    expect(v.missing.map((m) => m.label).join(" | ")).toMatch(/biological age: Albumin/);
    expect(v.missing.map((m) => m.label).join(" | ")).toMatch(/Kidneys: .*Urine albumin:creatinine ratio/);
    expect(v.nextMove.title.length).toBeGreaterThan(0);
    // Seed wearables end 2026-10-20: described as stale, never as a current change.
    expect(v.changes.wearables.every((w) => w.kind === "stale")).toBe(true);
    for (const t of v.top) expect(t.detail.replace("not evidence that one causes the other", "")).not.toMatch(CAUSAL_PATTERN);
    expect(buildPreventiveView(snap, await repo.listTimelineNotes(DEMO_PROFILE_ID), ASOF)).toEqual(v);
  });
});
