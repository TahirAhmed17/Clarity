import type { Biomarker, Profile } from "@/lib/domain";
import { rangeStatus } from "../biomarkers/range";

/**
 * Validated risk tools (M7.1): a versioned registry of candidate methods with what each needs,
 * who it was built for, and whether Clarity may use it. Eligibility is enforced, and an estimate
 * is only ever produced when BOTH the person is eligible AND the method is verified and licensed
 * for use in Clarity. In this version no method meets the second condition, so no risk number is
 * produced. The AI must never estimate risk either.
 * Methodology: docs/risk-assessment-methodology.md (facts verified from the sources on 2026-11-29).
 */

export const RISK_REGISTRY_VERSION = "risk-registry-0.1";

export type InputKey =
  | "age"
  | "sex"
  | "total_cholesterol"
  | "hdl_cholesterol"
  | "systolic_bp"
  | "smoking"
  | "diabetes_status"
  | "bp_treatment"
  | "prior_cvd_or_statin"
  | "ethnicity"
  | "bmi"
  | "deprivation_postcode"
  | "family_history_chd"
  | "region"
  | "other_conditions";

export const INPUT_LABEL: Record<InputKey, string> = {
  age: "Age",
  sex: "Sex",
  total_cholesterol: "Total cholesterol",
  hdl_cholesterol: "HDL cholesterol",
  systolic_bp: "Systolic blood pressure",
  smoking: "Smoking status",
  diabetes_status: "Diabetes diagnosis",
  bp_treatment: "Blood pressure treatment",
  prior_cvd_or_statin: "Previous heart disease or stroke, or statin use",
  ethnicity: "Ethnicity",
  bmi: "Body mass index",
  deprivation_postcode: "Postcode (deprivation)",
  family_history_chd: "Family history of early heart disease",
  region: "Country risk region",
  other_conditions: "Other conditions (e.g. AF, CKD, rheumatoid arthritis)",
};

/** Inputs Clarity has no way to collect yet. A lab value (e.g. HbA1c) is never turned into a diagnosis. */
export const NOT_COLLECTED: InputKey[] = ["systolic_bp", "smoking", "diabetes_status", "bp_treatment", "prior_cvd_or_statin", "ethnicity", "bmi", "deprivation_postcode", "family_history_chd", "region", "other_conditions"];

export type MethodStatus = "verified_and_licensed" | "equations_not_verified" | "licence_does_not_permit";

export interface RiskTool {
  id: string;
  name: string;
  citation: string;
  doi: string;
  population: string;
  ageRange: { min: number; max: number | null };
  outcome: string;
  inputs: InputKey[];
  exclusions: string[];
  methodStatus: MethodStatus;
  methodNote: string;
  oversight: string;
}

export const RISK_TOOLS: RiskTool[] = [
  {
    id: "qrisk3",
    name: "QRISK3",
    citation: "Hippisley-Cox J, Coupland C, Brindle P. Development and validation of QRISK3 risk prediction algorithms to estimate future risk of cardiovascular disease. BMJ 2017;357:j2099.",
    doi: "10.1136/bmj.j2099",
    population: "Adults aged 25–84 in England (QResearch general practices); developed for and intended for use in the UK.",
    ageRange: { min: 25, max: 84 },
    outcome: "10-year risk of cardiovascular disease",
    inputs: ["age", "sex", "ethnicity", "deprivation_postcode", "systolic_bp", "bmi", "total_cholesterol", "hdl_cholesterol", "smoking", "family_history_chd", "diabetes_status", "bp_treatment", "other_conditions"],
    exclusions: ["Existing coronary heart disease, stroke or TIA", "Already taking a statin"],
    methodStatus: "licence_does_not_permit",
    methodNote: "qrisk.org forbids using its site to obtain scores or to develop or test software, and directs applications to a licensed engine registered as a medical device. Clarity doesn't hold that licence.",
    oversight: "The QRISK3 site states that medical decisions should be taken with a doctor, and that its web calculator isn't for direct clinical care.",
  },
  {
    id: "score2",
    name: "SCORE2",
    citation: "SCORE2 working group and ESC Cardiovascular risk collaboration. SCORE2 risk prediction algorithms. European Heart Journal 2021;42(25):2439-2454.",
    doi: "10.1093/eurheartj/ehab309",
    population: "Adults aged 40–69 in Europe without previous cardiovascular disease or diabetes; four country risk regions.",
    ageRange: { min: 40, max: 69 },
    outcome: "10-year risk of fatal and non-fatal cardiovascular disease",
    inputs: ["age", "sex", "smoking", "systolic_bp", "total_cholesterol", "hdl_cholesterol", "region"],
    exclusions: ["Previous cardiovascular disease", "Diabetes"],
    methodStatus: "equations_not_verified",
    methodNote: "The model coefficients are in the full paper and its supplement, which couldn't be read and checked. Clarity won't run unverified equations.",
    oversight: "Intended for use by clinicians with the person, as part of a risk conversation.",
  },
  {
    id: "score2-op",
    name: "SCORE2-OP",
    citation: "SCORE2-OP working group and ESC Cardiovascular risk collaboration. SCORE2-OP risk prediction algorithms. European Heart Journal 2021;42(25):2455-2467.",
    doi: "10.1093/eurheartj/ehab312",
    population: "Adults aged 70 and over in Europe; four geographical risk regions.",
    ageRange: { min: 70, max: null },
    outcome: "5- and 10-year risk of cardiovascular events",
    inputs: ["age", "sex", "smoking", "diabetes_status", "systolic_bp", "total_cholesterol", "hdl_cholesterol", "region"],
    exclusions: ["Previous cardiovascular disease"],
    methodStatus: "equations_not_verified",
    methodNote: "Coefficients not verified from the full text.",
    oversight: "The authors describe it as supporting shared decision-making between clinicians and patients.",
  },
];

export interface ToolAssessment {
  tool: RiskTool;
  eligible: boolean;
  estimate: null;
  inputs: { key: InputKey; label: string; status: "available" | "missing" | "not_collected"; value?: string }[];
  reasons: string[];
}

export interface RiskFactor {
  name: string;
  value: string;
  status: "above" | "below" | "within" | "no_range";
  refText: string | null;
  observedOn: string | null;
}

export interface RiskAssessmentReport {
  version: string;
  tools: ToolAssessment[];
  /** Lab-based factors Clarity can see, always shown instead of an estimate. */
  factors: RiskFactor[];
  notCollected: string[];
  note: string;
}

const LIPIDS_AND_GLYCAEMIA = ["CHOL_TOTAL", "HDL", "LDL", "TRIG", "NON_HDL", "HBA1C", "GLUCOSE_FASTING"];

function latest(biomarkers: Biomarker[], code: string) {
  return biomarkers.filter((b) => b.code === code && b.observedOn).sort((a, b) => (b.observedOn ?? "").localeCompare(a.observedOn ?? ""))[0] ?? null;
}

export function assessRisk(profile: Pick<Profile, "birthYear" | "sexAtBirth">, biomarkers: Biomarker[], asOf: string): RiskAssessmentReport {
  const age = profile.birthYear ? Number(asOf.slice(0, 4)) - profile.birthYear : null;
  const have: Partial<Record<InputKey, string>> = {};
  if (age !== null) have.age = `${age} (from birth year)`;
  if (profile.sexAtBirth) have.sex = profile.sexAtBirth;
  const tc = latest(biomarkers, "CHOL_TOTAL");
  const hdl = latest(biomarkers, "HDL");
  if (tc) have.total_cholesterol = `${tc.valueText} ${tc.unitAsReported ?? ""} (${tc.observedOn})`;
  if (hdl) have.hdl_cholesterol = `${hdl.valueText} ${hdl.unitAsReported ?? ""} (${hdl.observedOn})`;

  const tools = RISK_TOOLS.map((tool): ToolAssessment => {
    const inputs = tool.inputs.map((key) => ({
      key,
      label: INPUT_LABEL[key],
      status: have[key] ? ("available" as const) : NOT_COLLECTED.includes(key) ? ("not_collected" as const) : ("missing" as const),
      ...(have[key] ? { value: have[key] } : {}),
    }));
    const reasons: string[] = [];
    if (age === null) reasons.push("Age is unknown (add a birth year).");
    else if (age < tool.ageRange.min || (tool.ageRange.max !== null && age > tool.ageRange.max)) {
      reasons.push(`Age ${age} is outside the population it was built for (${tool.ageRange.min}${tool.ageRange.max ? `–${tool.ageRange.max}` : "+"}).`);
    }
    const missing = inputs.filter((i) => i.status !== "available");
    if (missing.length) reasons.push(`${missing.length} of ${inputs.length} inputs aren't available: ${missing.map((m) => m.label).join(", ")}.`);
    if (tool.exclusions.length) reasons.push(`Clarity can't check the exclusions (${tool.exclusions.join("; ").toLowerCase()}).`);
    const eligible = reasons.length === 0;
    // Even a fully eligible person gets no number unless the method is verified AND licensed.
    if (tool.methodStatus !== "verified_and_licensed") reasons.push(tool.methodNote);
    return { tool, eligible, estimate: null, inputs, reasons };
  });

  const factors: RiskFactor[] = LIPIDS_AND_GLYCAEMIA.flatMap((code) => {
    const b = latest(biomarkers, code);
    if (!b) return [];
    const st = rangeStatus(b.valueNumeric, b.refLow, b.refHigh);
    return [{ name: b.nameAsReported, value: `${b.valueText}${b.unitAsReported ? ` ${b.unitAsReported}` : ""}`, status: st === "not_numeric" ? "no_range" : st, refText: b.refText, observedOn: b.observedOn }];
  });

  return {
    version: RISK_REGISTRY_VERSION,
    tools,
    factors,
    notCollected: NOT_COLLECTED.map((k) => INPUT_LABEL[k]),
    note: "No risk percentage is shown. Cardiovascular risk tools need inputs Clarity doesn't collect, such as blood pressure and smoking, and Clarity can only run a tool whose equations are verified and whose licence allows it. A GP or practice nurse can calculate a validated risk score with you.",
  };
}
