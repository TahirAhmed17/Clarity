import { HEALTH_DISCLAIMER } from "@/lib/constants";
import type { CompanionResponse } from "./schemas";

/**
 * Possible emergencies get one fixed answer, immediately, and never reach an AI engine or the
 * recommendation rules. Deliberately broad: a false alarm costs a sentence, a miss could cost a life.
 * General information questions ("how can I prevent a stroke?") don't match.
 */
const SELF_HARM = /\b(suicid(?:e|al)|kill(?:ing)? myself|end(?:ing)? my life|want to die|don'?t want to (?:live|be alive)|hurt(?:ing)? myself|harm(?:ing)? myself|self[- ]harm)\b/i;

const URGENT = [
  /\b(chest|heart)\b[^.?!]{0,25}\b(pain|pains|tight|tightness|pressure|crushing|squeezing|hurts?)\b/i,
  /\b(pain|tightness|pressure)\b[^.?!]{0,15}\b(in|across|on) (?:my |the )?chest\b/i,
  /\b(can'?t|cannot|can not|struggling to|unable to|hard to|difficulty|trouble) (?:breathe|breathing)\b/i,
  /\b(having|had|is this|this is|think it'?s) (?:a |an )?(stroke|heart attack|seizure)\b/i,
  /\b(face|mouth) (?:is |has )?(?:drooping|drooped|numb)|\bslurr(?:ed|ing) (?:my )?(?:speech|words)\b|\b(sudden|one)[- ](?:side(?:d)? )?(?:weakness|numbness)\b/i,
  /\b(cough|coughing|vomit|vomiting|throwing up) (?:up )?blood\b|\b(?:bleeding (?:heavily|a lot)|won'?t stop bleeding|severe bleeding)\b/i,
  /\b(passed out|unconscious|unresponsive|collapsed)\b/i,
  /\b(overdosed|taken an overdose|took an overdose|(?:took|taken|swallowed) (?:too many|a lot of|all (?:of )?my) (?:tablets|pills|medicines?|meds|capsules))\b/i,
  /\b(throat|tongue|face) (?:is |are )?(?:swelling|swollen|closing)\b/i,
];

export type EmergencyKind = "urgent" | "self_harm";

export function emergencyKind(q: string | null): EmergencyKind | null {
  if (!q) return null;
  if (SELF_HARM.test(q)) return "self_harm";
  return URGENT.some((r) => r.test(q)) ? "urgent" : null;
}

export function emergencyResponse(kind: EmergencyKind): CompanionResponse {
  const selfHarm = kind === "self_harm";
  return {
    noticed: [],
    whyItMatters: selfHarm
      ? "You deserve support from a person right now, and Clarity can't give that. If you can, stay near someone you trust while you make the call."
      : "What you describe can be serious and needs a person to assess it now. Clarity can't assess emergencies, and your lab results can't rule one out. Don't drive yourself.",
    nextMove: {
      title: selfHarm ? "Please talk to someone right now" : "Get emergency help now",
      detail: selfHarm
        ? "In India, call Tele-MANAS, the national mental health helpline, on 14416. It is toll-free. If you are in immediate danger, call 112. Elsewhere, call your local emergency number."
        : "In India, call 112. Elsewhere, call your local emergency number. If someone is with you, tell them now.",
      category: "professional",
    },
    supportingActions: [],
    evidence: [],
    limitations: ["This is a fixed safety message, not an assessment of what is wrong."],
    followUps: [],
    flagForProfessional: true,
    safety: { flagForProfessional: true, reasons: ["You described something that may need urgent help"], interventions: [] },
    engine: "safety-rules",
    engineNotice: null,
    nextMoveReasons: [],
    sources: [],
    doctorHandoff: null,
    disclaimer: HEALTH_DISCLAIMER,
  };
}
