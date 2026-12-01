import { HEALTH_DISCLAIMER } from "@/lib/constants";
import type { CompanionResponse, HealthContext } from "./schemas";

/**
 * Medication and dose questions never reach an AI engine. Clarity can't recommend starting, stopping
 * or changing prescribed treatment, so it answers with a fixed explanation and the doctor handoff.
 */
export const DOCTOR_CTA = "Prepare a question for my doctor" as const;

const MEDICATION = /\b(doses?|dosage|dosing|mg|mcg|medications?|medicines?|meds|tablets?|pills?|prescri\w*|treatment|statins?|metformin|insulin|levothyroxine|thyroxine|blood thinners?|warfarin|antibiotics?|drugs?)\b/i;

export function isMedicationQuestion(q: string | null): boolean {
  return !!q && MEDICATION.test(q);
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
      "Clarity can't recommend starting, stopping, combining or changing the dose of a medicine, or changing prescribed treatment. Those decisions depend on your full history and belong with the clinician who prescribed it. What Clarity can do is help you take a clear question and the relevant results to that conversation.",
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
    safety: { flagForProfessional: true, reasons: ["You asked about a medicine, dose or treatment"], interventions: [] },
    engine: "safety-rules",
    engineNotice: null,
    nextMoveReasons: ["you asked about a medicine, dose or treatment, which only your clinician can decide"],
    sources: [],
    doctorHandoff: { label: DOCTOR_CTA, href: doctorHandoffHref(question) },
    disclaimer: HEALTH_DISCLAIMER,
  };
}
