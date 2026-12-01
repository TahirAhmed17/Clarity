import type { PersonalMeasurements } from "./domain";

/**
 * Body mass index (BMI) = weight (kg) / height (m)².
 * Adult categories (CDC) apply only from age 20. For ages 2–19 BMI must be read against age- and
 * sex-specific growth charts, which Clarity does NOT implement, so no category or percentile is
 * given. Under 2, BMI isn't the right measure at all: a clinician assesses growth instead.
 * References: https://www.cdc.gov/bmi/faq/ · https://www.cdc.gov/bmi/child-teen-calculator/ ·
 * https://www.cdc.gov/growth-chart-training/hcp/using-bmi/screening-measure.html
 */

export const BMI_SOURCES = [
  { label: "CDC: About BMI (FAQ)", url: "https://www.cdc.gov/bmi/faq/" },
  { label: "CDC: Child and teen BMI calculator", url: "https://www.cdc.gov/bmi/child-teen-calculator/" },
] as const;

export const BMI_SCREENING_NOTE = "BMI is a screening measure, not a diagnosis. It doesn't measure body fat or health directly.";
export const CHILD_NOTE = "BMI calculated. Age-appropriate interpretation is not available in this demo.";
export const UNDER_TWO_NOTE = "BMI isn't used under age 2. A clinician assesses growth with growth charts instead.";

/** Plausible input bounds: outside them we ask the person to check, rather than calculate. */
const BOUNDS = { heightCm: [40, 250], weightKg: [2, 350], ageYears: [0, 120] } as const;

export type AdultCategory = "Underweight" | "Healthy weight" | "Overweight" | "Obesity";

export type BmiResult =
  | { status: "calculated"; value: number; display: string; group: "adult"; category: AdultCategory; note: string }
  | { status: "calculated"; value: number; display: string; group: "child"; category: null; note: string }
  | { status: "not_applicable"; group: "under_two"; note: string }
  | { status: "unavailable"; missing: ("age" | "height" | "weight")[]; invalid: ("age" | "height" | "weight")[]; note: string };

export function adultCategory(bmi: number): AdultCategory {
  if (bmi < 18.5) return "Underweight";
  if (bmi < 25) return "Healthy weight";
  if (bmi < 30) return "Overweight";
  return "Obesity";
}

const ok = (v: number | null | undefined, [lo, hi]: readonly [number, number]) => typeof v === "number" && Number.isFinite(v) && v > 0 && v >= lo && v <= hi;

/** Inputs in canonical units (years, cm, kg). Missing → null. */
export function calculateBmi(input: { ageYears: number | null; heightCm: number | null; weightKg: number | null }): BmiResult {
  const missing: ("age" | "height" | "weight")[] = [];
  const invalid: ("age" | "height" | "weight")[] = [];
  const check = (key: "age" | "height" | "weight", v: number | null, b: readonly [number, number]) => {
    if (v === null || v === undefined) missing.push(key);
    else if (!(key === "age" ? Number.isFinite(v) && v >= b[0] && v <= b[1] : ok(v, b))) invalid.push(key);
  };
  check("age", input.ageYears, BOUNDS.ageYears);
  check("height", input.heightCm, BOUNDS.heightCm);
  check("weight", input.weightKg, BOUNDS.weightKg);
  if (missing.length || invalid.length) {
    const words = { age: "age", height: "height", weight: "weight" };
    const parts = [
      missing.length ? `add your ${missing.map((k) => words[k]).join(" and ")}` : "",
      invalid.length ? `check your ${invalid.map((k) => words[k]).join(" and ")} (the value looks outside a plausible range)` : "",
    ].filter(Boolean);
    return { status: "unavailable", missing, invalid, note: `BMI needs your age, height and weight. To calculate it, ${parts.join(", and ")}.` };
  }
  const age = input.ageYears!;
  if (age < 2) return { status: "not_applicable", group: "under_two", note: UNDER_TWO_NOTE };
  const m = input.heightCm! / 100;
  const value = input.weightKg! / (m * m);
  const display = value.toFixed(1);
  if (age < 20) return { status: "calculated", value, display, group: "child", category: null, note: CHILD_NOTE };
  return { status: "calculated", value, display, group: "adult", category: adultCategory(value), note: BMI_SCREENING_NOTE };
}

/** Age today from a stored measurement (age at a date), else from birth year (approximate). */
export function currentAge(m: PersonalMeasurements, birthYear: number | null, today = new Date()): number | null {
  if (m.ageYears) {
    const since = m.ageYears.recordedOn ? Math.max(0, (today.getTime() - Date.parse(m.ageYears.recordedOn)) / (365.25 * 86_400_000)) : 0;
    return Math.floor((m.ageYears.value + since) * 10) / 10;
  }
  return birthYear ? today.getFullYear() - birthYear : null;
}

export function bmiFor(m: PersonalMeasurements, birthYear: number | null, today = new Date()) {
  return calculateBmi({ ageYears: currentAge(m, birthYear, today), heightCm: m.heightCm?.value ?? null, weightKg: m.weightKg?.value ?? null });
}
