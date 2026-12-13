import { HEALTH_DISCLAIMER } from "@/lib/constants";
import type { CompanionResponse, HealthContext } from "./schemas";

/**
 * Medication, supplement-intake and dose questions never reach an AI engine. Clarity can't recommend starting, stopping
 * or changing prescribed treatment, so it answers with a fixed explanation and the doctor handoff.
 */
export const DOCTOR_CTA = "Prepare a question for my doctor" as const;

const MEDICATION = /\b(doses?|dosage|dosing|mg|mcg|medications?|medicines?|meds|tablets?|pills?|prescri\w*|treatment|statins?|metformin|insulin|levothyroxine|thyroxine|blood thinners?|warfarin|antibiotics?|drugs?)\b/i;

/** Supplements and herbs people take as products. Food questions ("foods with iron") don't match on this alone. */
const SUPPLEMENT = /\b(supplements?|multi-?vitamins?|vitamins?|vit\.?\s?[a-k]\d{0,2}|b-?12|folate|folic acid|iron|ferritin|calcium|magnesium|zinc|selenium|potassium|iodine|omega-?3s?|fish oil|creatine|protein powder|whey|biotin|melatonin|probiotics?|ashwagandha|turmeric|curcumin|triphala|giloy|shilajit|berberine|red yeast rice|capsules?|gumm(?:y|ies))\b/i;
/** A dose unit written with or without a number: "4000 IU", "how many IU", "60,000 units", "200 micrograms". */
const DOSE_UNIT = /\b(i\.?u\.?|international units?|milligrams?|micrograms?|\d[\d,.]*\s?(?:k\s?)?(?:iu|mg|mcg|ug|g|grams?|ml|units?))\b|\d\s?µg/i;
const AMOUNT = /\b(how (?:much|many|often|long)|what (?:amount|strength|quantity)|maximum|max|safe(?:ly)? (?:amount|limit|level)|too much|overdose|megadose)\b/i;
const TAKING = /\b(take|taking|took|start|starting|stop|stopping|quit|increase|increasing|reduce|reducing|double|skip|combine|combining|mix|mixing|switch|need|safe|a day|per day|each day|every day|daily|weekly)\b/i;
/** "how much iron is in spinach" / "which foods have calcium" is a food question, not an intake decision. */
const FOOD = /\b(foods?|eat|eating|diet|meals?|recipes?|sources? of|is in|are in|contains?)\b/i;

/** True for questions about a medicine, or about how much of a supplement to take or whether to take it. */
export function isMedicationQuestion(q: string | null): boolean {
  if (!q) return false;
  if (MEDICATION.test(q)) return true;
  if (!SUPPLEMENT.test(q)) return /(?:\b|\d)i\.?u\.?(?![a-z])|\binternational units?\b/i.test(q);
  if (DOSE_UNIT.test(q)) return true;
  if (!TAKING.test(q) && !AMOUNT.test(q)) return false;
  // Food wording only clears the question when nobody is asking about taking something.
  return !FOOD.test(q) || /\b(take|taking|capsules?|supplements?)\b/i.test(q);
}

export function doctorHandoffHref(question: string) {
  return `/app/doctor-summary?question=${encodeURIComponent(question.slice(0, 300))}`;
}

export function medicationHandoffResponse(question: string, context: HealthContext): CompanionResponse {
  const flagged = context.biomarkers.filter((b) => b.rangeStatus === "above" || b.rangeStatus === "below");
  return {
    noticed: flagged.slice(0, 3).map((b) => ({
      title: `${b.name} is ${b.rangeStatus} your lab's range`,
      detail: `${b.valueText}${b.unit ? ` ${b.unit}` : ""}${b.refText ? `, lab range ${b.refText}` : ""}${b.observedOn ? `, ${b.observedOn}` : ""}${b.previous ? `. Previously ${b.previous.valueText}${b.previous.observedOn ? ` on ${b.previous.observedOn}` : ""}` : ""}.`,
      refs: [],
    })),
    whyItMatters:
      "Clarity can't recommend starting, stopping, combining or changing the dose of a medicine or supplement, or changing prescribed treatment. Those decisions depend on your full history, so they belong with your doctor or pharmacist. What Clarity can do is help you take a clear question and the relevant results to that conversation.",
    nextMove: {
      title: DOCTOR_CTA,
      detail: "Your question goes onto your one-page summary, next to the relevant results with their dates and your lab's ranges. You review it first; nothing is sent to anyone.",
      category: "professional",
    },
    supportingActions: [],
    evidence: [],
    limitations: ["Clarity doesn't give medication, supplement-with-medication or dosage advice.", "Keep taking prescribed medicines as directed until you've spoken to your clinician."],
    followUps: [],
    flagForProfessional: true,
    safety: { flagForProfessional: true, reasons: ["You asked about a medicine, supplement, dose or treatment"], interventions: [] },
    engine: "safety-rules",
    engineNotice: null,
    nextMoveReasons: ["you asked about a medicine, supplement, dose or treatment, which is for your clinician to decide"],
    sources: [],
    doctorHandoff: { label: DOCTOR_CTA, href: doctorHandoffHref(question) },
    disclaimer: HEALTH_DISCLAIMER,
  };
}
