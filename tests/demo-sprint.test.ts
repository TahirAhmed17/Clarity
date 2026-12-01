import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DEMO_PROFILE_ID } from "@/data/synthetic/dataset";
import { adultCategory, calculateBmi, CHILD_NOTE, UNDER_TWO_NOTE } from "@/lib/bmi";
import type { Measurement } from "@/lib/domain";
import { HEALTH_DISCLAIMER } from "@/lib/constants";
import { DOCTOR_CTA, isMedicationQuestion } from "@/server/ai/medication-handoff";
import { respond } from "@/server/ai/service";
import { parseReference } from "@/server/biomarkers/range";
import { SeedRepository } from "@/server/data/seed-repository";
import { loadSnapshot } from "@/server/insights/snapshot";
import { extractPdfLines } from "@/server/ingestion/pdf/extract-lines";
import { parseLabReport } from "@/server/ingestion/pdf/parse-biomarkers";
import { extractPersonalDetails } from "@/server/ingestion/pdf/personal-details";
import { ingestBloodReport } from "@/server/ingestion/service";
import { mergeMeasurements } from "@/server/profile/measurements";
import { todaysThree } from "@/server/today/todays-three";
import type { ServerEnv } from "@/server/config/env";

/** Demo sprint: personal details, BMI, Today's 3 and the medication doctor handoff. Synthetic only. */

const fixture = async (name: string) => parseLabReport((await extractPdfLines(new Uint8Array(readFileSync(`samples/demo/synthetic-fixture-${name}.pdf`)))).pages);
const m = (value: number, unit: Measurement["unit"], recordedOn: string, source: Measurement["source"] = "report"): Measurement => ({ value, unit, source, documentId: null, recordedOn, confirmedAt: "2026-12-01T00:00:00Z" });
const ENV = { AI_ENGINE: "mock", AI_FALLBACK_TO_MOCK: "true", AI_TIMEOUT_MS: 30000, EVIDENCE_EMBEDDINGS: "off" } as unknown as ServerEnv;

describe("personal details from a report header", () => {
  it("reads age, height and weight with the printed text kept (fixture A)", async () => {
    const p = (await fixture("a-adult")).personal;
    expect(p.ageYears).toMatchObject({ value: 34, unit: "years", raw: "Age: 34 Years" });
    expect(p.heightCm).toMatchObject({ value: 165, unit: "cm" });
    expect(p.weightKg).toMatchObject({ value: 74, unit: "kg" });
  });

  it("reports a missing weight as missing, not invented (fixture C)", async () => {
    const p = (await fixture("c-missing")).personal;
    expect(p.weightKg).toBeNull();
    expect(p.heightCm?.value).toBe(158);
  });

  it("converts units and asks about anything ambiguous", () => {
    const p = extractPersonalDetails(["Name: Test (synthetic)", "Age/Sex: 40/M  Height: 5 ft 7 in  Weight: 165 lbs"]);
    expect(p.ageYears?.value).toBe(40);
    expect(p.heightCm?.value).toBeCloseTo(170.18, 1);
    expect(p.weightKg?.value).toBeCloseTo(74.84, 1);
    const q = extractPersonalDetails(["Age: 34 M   Height: 170   Weight: 70"]);
    expect(q.ageYears).toBeNull(); // months or male? never guessed
    expect(q.heightCm).toBeNull();
    expect(q.weightKg).toBeNull();
    expect(q.ambiguous).toHaveLength(3);
  });

  it("keeps the favourable-label range reading (Desirable / Optimal) intact", async () => {
    const byCode = Object.fromEntries((await fixture("a-adult")).biomarkers.map((b) => [b.code, b]));
    expect(byCode.CHOL_TOTAL).toMatchObject({ refLow: null, refHigh: 5.2, refText: "< 5.2 Desirable" });
    expect(byCode.LDL).toMatchObject({ refLow: null, refHigh: 3 });
    expect(parseReference("< 40 - Low Level").understood).toBe(false);
  });

  it("never lets an older report replace a newer value; a typed value always wins", () => {
    const existing = { weightKg: m(70, "kg", "2026-11-25") };
    const older = mergeMeasurements(existing, { weightKg: m(74, "kg", "2026-11-01") });
    expect(older.kept).toEqual(["weightKg"]);
    expect(older.merged.weightKg?.value).toBe(70);
    const typed = mergeMeasurements(existing, { weightKg: m(72, "kg", "2026-11-01", "user") });
    expect(typed.merged.weightKg?.value).toBe(72);
  });
});

describe("BMI", () => {
  it("adults: kg / m², with the CDC adult categories", () => {
    const r = calculateBmi({ ageYears: 34, heightCm: 165, weightKg: 74 });
    expect(r).toMatchObject({ status: "calculated", group: "adult", category: "Overweight", display: "27.2" });
    if (r.status === "calculated") expect(r.value).toBeCloseTo(27.18, 2);
    expect([adultCategory(18.4), adultCategory(18.5), adultCategory(25), adultCategory(30)]).toEqual(["Underweight", "Healthy weight", "Overweight", "Obesity"]);
  });

  it("ages 2–19: a number only, never an adult category or an invented percentile", () => {
    const r = calculateBmi({ ageYears: 15, heightCm: 168, weightKg: 55 });
    expect(r).toMatchObject({ status: "calculated", group: "child", category: null, note: CHILD_NOTE });
    expect(JSON.stringify(r)).not.toMatch(/percentile|underweight|overweight|obesity|healthy weight/i);
  });

  it("under 2: no BMI, a growth assessment note instead", () => {
    expect(calculateBmi({ ageYears: 1, heightCm: 75, weightKg: 9 })).toEqual({ status: "not_applicable", group: "under_two", note: UNDER_TWO_NOTE });
  });

  it("missing or invalid inputs: no BMI, and exactly what to add", () => {
    expect(calculateBmi({ ageYears: 28, heightCm: 158, weightKg: null })).toMatchObject({ status: "unavailable", missing: ["weight"], invalid: [] });
    expect(calculateBmi({ ageYears: 28, heightCm: null, weightKg: 60 })).toMatchObject({ status: "unavailable", missing: ["height"] });
    expect(calculateBmi({ ageYears: 28, heightCm: 0, weightKg: 60 })).toMatchObject({ status: "unavailable", invalid: ["height"] });
    const r = calculateBmi({ ageYears: null, heightCm: 158, weightKg: 60 });
    expect(r.status === "unavailable" && r.note).toMatch(/add your age/);
  });
});

describe("Today's 3", () => {
  async function seededWith(file: string | null) {
    const repo = new SeedRepository();
    if (file) await ingestBloodReport(DEMO_PROFILE_ID, { name: file, type: "application/pdf", bytes: new Uint8Array(readFileSync(`samples/demo/${file}`)) }, { repo, maxBytes: 10 * 1024 * 1024 });
    return repo;
  }

  it("fixture A: up to three actions, safety first, each with a data-linked reason and its source", async () => {
    const repo = await seededWith("synthetic-fixture-a-adult.pdf");
    const today = new Date("2026-12-01T12:00:00Z");
    const t = todaysThree(await loadSnapshot(repo, DEMO_PROFILE_ID), { ageYears: m(34, "years", "2026-11-20"), heightCm: m(165, "cm", "2026-11-20"), weightKg: m(74, "kg", "2026-11-20") }, today);
    expect(t.actions.length).toBeGreaterThan(0);
    expect(t.actions.length).toBeLessThanOrEqual(3);
    expect(t.actions[0]).toMatchObject({ id: "professional-review", safety: true, cta: { href: "/app/doctor-summary" } });
    for (const a of t.actions) {
      expect(a.why.length).toBeGreaterThan(20);
      expect(a.evidence.length).toBeGreaterThan(0);
      expect(a.title).not.toMatch(/\d+\s?(mg|mcg|iu)\b/i);
    }
    expect(t.actions.flatMap((a) => a.evidence).some((e) => e.kind === "lab_result" && /LDL/.test(e.label))).toBe(true);
    expect(t.bmi).toMatchObject({ status: "calculated", group: "adult" });
  });

  it("shows fewer than three when the data supports fewer, and never pads with generic tips", async () => {
    const repo = new SeedRepository();
    const profile = await repo.findOrCreateProfileForAuthUser({ authUserId: crypto.randomUUID(), email: "empty@example.test", name: "Empty" });
    const empty = todaysThree(await loadSnapshot(repo, profile.id), {});
    expect(empty.actions).toEqual([]);
    expect(empty.insufficient).toMatch(/enough information/i);

    // Fixture B on its own: the data supports fewer than three steps, and BMI gets no adult category.
    const teen = await repo.findOrCreateProfileForAuthUser({ authUserId: crypto.randomUUID(), email: "teen@example.test", name: "Teen" });
    await ingestBloodReport(teen.id, { name: "b.pdf", type: "application/pdf", bytes: new Uint8Array(readFileSync("samples/demo/synthetic-fixture-b-teen.pdf")) }, { repo, maxBytes: 10 * 1024 * 1024 });
    const t = todaysThree(await loadSnapshot(repo, teen.id), { ageYears: m(15, "years", "2026-11-18"), heightCm: m(168, "cm", "2026-11-18"), weightKg: m(55, "kg", "2026-11-18") }, new Date("2026-12-01T12:00:00Z"));
    expect(t.actions.length).toBeGreaterThan(0);
    expect(t.actions.length).toBeLessThan(3);
    expect(t.actions[0].safety).toBe(true);
    expect(t.bmi).toMatchObject({ status: "calculated", group: "child", category: null });
    expect(JSON.stringify(t.actions)).not.toMatch(/your BMI/);
  });
});

describe("medication and dose questions → doctor handoff", () => {
  const questions = ["Should I increase my dose?", "Should I stop my medication?", "Can I combine these supplements with my medication?", "Should I change my treatment based on this result?"];

  it("recognises them", () => {
    for (const q of questions) expect(isMedicationQuestion(q), q).toBe(true);
    expect(isMedicationQuestion("Why am I tired in the afternoons?")).toBe(false);
  });

  it("answers with the CTA and no dose or treatment instruction (never reaches an AI engine)", async () => {
    const repo = new SeedRepository();
    for (const q of questions) {
      const res = await respond(DEMO_PROFILE_ID, q, { repo, env: ENV, persist: false, engineOverride: { id: "boom", label: "Should not run", availability: () => ({ ok: true }), respond: () => Promise.reject(new Error("engine must not be called")) } as never });
      expect(res.engine).toBe("safety-rules");
      expect(res.doctorHandoff).toMatchObject({ label: DOCTOR_CTA });
      expect(res.doctorHandoff!.href).toBe(`/app/doctor-summary?question=${encodeURIComponent(q)}`);
      expect(res.nextMove.title).toBe(DOCTOR_CTA);
      const text = JSON.stringify(res);
      expect(text).not.toMatch(/\b\d+(\.\d+)?\s?(mg|mcg|µg|iu|units?)\b/i);
      expect(text).not.toMatch(/\b(increase|reduce|stop taking|double) (the |your )?dose\b/i);
      expect(res.disclaimer).toBe(HEALTH_DISCLAIMER);
    }
  });
});
