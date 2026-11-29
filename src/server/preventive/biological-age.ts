import type { Biomarker } from "@/lib/domain";
import { toCanonical } from "../biomarkers/definitions";

/**
 * Experimental biological age (M5.4).
 *
 * Candidate method: Phenotypic Age (Levine et al. 2018, Aging 10:573; validated in Liu et al.
 * 2018, PLOS Med 15:e1002718): chronological age plus nine routine blood markers.
 *
 * Clarity checks ELIGIBILITY in full, but does NOT calculate a number in this version:
 * the two primary publications print different values for two coefficients (glucose, RDW) and
 * for the final conversion, and the definitive equation (Levine 2018, Supplement 1) could not be
 * verified. An unverified formula would produce a precise-looking but untrustworthy age.
 * See docs/biological-age-methodology.md. The AI must never estimate an age either.
 */

export const BIO_AGE_METHOD_VERSION = "biological-age-0.1-withheld";

export interface RequiredInput {
  code: string;
  /** Alternatives accepted for this input (e.g. hs-CRP or CRP). */
  codes: string[];
  label: string;
  unit: string;
}

export const PHENOAGE_INPUTS: RequiredInput[] = [
  { code: "ALBUMIN", codes: ["ALBUMIN"], label: "Albumin", unit: "g/L" },
  { code: "CREATININE", codes: ["CREATININE"], label: "Creatinine", unit: "umol/L" },
  { code: "GLUCOSE_FASTING", codes: ["GLUCOSE_FASTING"], label: "Fasting glucose", unit: "mmol/L" },
  { code: "CRP", codes: ["HSCRP", "CRP"], label: "C-reactive protein (CRP)", unit: "mg/L" },
  { code: "LYMPH_PCT", codes: ["LYMPH_PCT"], label: "Lymphocytes (%)", unit: "%" },
  { code: "MCV", codes: ["MCV"], label: "Mean cell volume", unit: "fL" },
  { code: "RDW", codes: ["RDW"], label: "Red cell distribution width", unit: "%" },
  { code: "ALP", codes: ["ALP"], label: "Alkaline phosphatase", unit: "U/L" },
  { code: "WBC", codes: ["WBC"], label: "White cell count", unit: "10^9/L" },
];

/** Age range of the published validation sample (NHANES IV, Liu et al. 2018: adults aged 20–84). */
export const VALIDATED_AGE_RANGE = { min: 20, max: 84 } as const;

export type BioAgeStatus = "not_eligible" | "eligible_estimate_withheld";

export interface BiologicalAgeResult {
  methodVersion: string;
  method: { name: string; references: { citation: string; url: string; licence: string }[] };
  status: BioAgeStatus;
  /** Always null in this version. */
  estimate: null;
  inputs: { label: string; unit: string; found: { valueText: string; unit: string | null; observedOn: string | null } | null; issue: string | null }[];
  /** The date of the single blood draw used, when all inputs come from one. */
  drawDate: string | null;
  age: { years: number | null; note: string };
  reasons: string[];
  limitations: string[];
}

export const REFERENCES = [
  { citation: "Levine ME et al. An epigenetic biomarker of aging for lifespan and healthspan. Aging (Albany NY). 2018;10(4):573-591.", url: "https://doi.org/10.18632/aging.101414", licence: "CC BY 3.0" },
  { citation: "Liu Z et al. A new aging measure captures morbidity and mortality risk across diverse subpopulations from NHANES IV: a cohort study. PLOS Medicine. 2018;15(12):e1002718.", url: "https://doi.org/10.1371/journal.pmed.1002718", licence: "CC0" },
];

export const LIMITATIONS = [
  "Phenotypic Age was developed in US population surveys (NHANES) to estimate mortality risk in groups. It isn't a diagnosis or a measure of how any one organ is ageing.",
  "It needs all nine markers from the same blood draw, a fasting sample, and an age between 20 and 84.",
  "One acute illness or infection can move CRP and white cells, and with them the estimate.",
  "Clarity withholds the number in this version because the published equations disagree on some constants; see the methodology notes.",
];

/** Checks whether the person's latest results could be used, and explains exactly what's missing. */
export function assessBiologicalAge(biomarkers: Biomarker[], birthYear: number | null, asOf: string): BiologicalAgeResult {
  const latestOf = (codes: string[]) =>
    biomarkers
      .filter((b) => b.code && codes.includes(b.code) && b.observedOn)
      .sort((a, b) => (b.observedOn ?? "").localeCompare(a.observedOn ?? "") || codes.indexOf(a.code!) - codes.indexOf(b.code!))[0] ?? null;

  const reasons: string[] = [];
  const inputs = PHENOAGE_INPUTS.map((req) => {
    const b = latestOf(req.codes);
    if (!b) return { label: req.label, unit: req.unit, found: null, issue: "Not measured" };
    let issue: string | null = null;
    if (b.valueNumeric === null) issue = `Reported as "${b.valueText}", not an exact number`;
    else if (!b.unitAsReported) issue = "No unit recorded";
    else {
      const c = toCanonical(b.code, b.valueNumeric, b.unitAsReported);
      if (!c.ok) issue = `Unit "${b.unitAsReported}" can't be converted safely`;
      else if (req.code === "CRP" && c.value <= 0) issue = "CRP must be above zero for this method";
    }
    return { label: req.label, unit: req.unit, found: { valueText: b.valueText, unit: b.unitAsReported, observedOn: b.observedOn }, issue };
  });

  const missing = inputs.filter((i) => !i.found).map((i) => i.label);
  if (missing.length) reasons.push(`Missing ${missing.length} of ${PHENOAGE_INPUTS.length} required markers: ${missing.join(", ")}.`);
  for (const i of inputs.filter((x) => x.found && x.issue)) reasons.push(`${i.label}: ${i.issue}.`);

  const dates = [...new Set(inputs.filter((i) => i.found).map((i) => i.found!.observedOn))];
  const drawDate = !missing.length && dates.length === 1 ? dates[0] : null;
  if (!missing.length && dates.length > 1) reasons.push(`The markers come from ${dates.length} different dates; the method needs a single blood draw.`);

  const years = birthYear ? Number(asOf.slice(0, 4)) - birthYear : null;
  const age = {
    years,
    note: years === null ? "No birth year on the profile." : "From birth year only, so it may be out by up to a year.",
  };
  if (years === null) reasons.push("Chronological age is needed (add a birth year).");
  else if (years < VALIDATED_AGE_RANGE.min || years > VALIDATED_AGE_RANGE.max) reasons.push(`Age ${years} is outside the validated range (${VALIDATED_AGE_RANGE.min}–${VALIDATED_AGE_RANGE.max}).`);

  const eligible = reasons.length === 0;
  if (eligible) reasons.push("All inputs are available, but Clarity doesn't show a number yet: the published equations disagree on some constants, and the definitive version couldn't be verified.");

  return {
    methodVersion: BIO_AGE_METHOD_VERSION,
    method: { name: "Phenotypic Age (Levine et al. 2018)", references: REFERENCES },
    status: eligible ? "eligible_estimate_withheld" : "not_eligible",
    estimate: null,
    inputs,
    drawDate,
    age,
    reasons,
    limitations: LIMITATIONS,
  };
}
