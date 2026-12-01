import { bmiFor, type BmiResult } from "@/lib/bmi";
import type { PersonalMeasurements } from "@/lib/domain";
import { flaggedFrom, recInputFrom, type Snapshot } from "../insights/snapshot";
import { recommend, type Recommendation } from "../recommendations/engine";

/**
 * Today's 3 (demo sprint): up to three actions for today, taken from the deterministic engine's
 * ranking. Never padded: if only one action is supported by the person's data, only one is shown.
 * Safety first: a result outside the lab's range puts "see a professional" at the top, and lifestyle
 * tips can't outrank it. Every action carries a reason and the data it came from.
 */

export interface TodayEvidence {
  label: string;
  detail: string;
  kind: "lab_result" | "calculated" | "wearable" | "goal" | "symptom";
}

export interface TodayAction {
  id: string;
  title: string;
  step: string;
  why: string;
  evidence: TodayEvidence[];
  category: Recommendation["category"];
  safety: boolean;
  cta: { label: string; href: string };
}

export interface TodaysThree {
  actions: TodayAction[];
  /** Shown instead of actions when nothing can be personalised yet. */
  insufficient: string | null;
  bmi: BmiResult;
}

const MAX = 3;

function evidenceFor(r: Recommendation, snap: Snapshot, bmi: BmiResult): TodayEvidence[] {
  const out: TodayEvidence[] = [];
  const docName = new Map(snap.documents.map((d) => [d.id, d.originalFilename]));
  const flaggedNames = new Set(r.id === "professional-review" ? flaggedFrom(snap.context).map((f) => f.name) : []);
  for (const reason of r.reasons) {
    const hit = snap.context.biomarkers.find((b) => reason.startsWith(`${b.name} is `));
    if (hit) flaggedNames.add(hit.name);
  }
  for (const name of flaggedNames) {
    const b = snap.context.biomarkers.find((x) => x.name === name);
    if (!b) continue;
    const row = snap.biomarkers.find((x) => x.nameAsReported === b.name && x.observedOn === b.observedOn);
    const from = row?.documentId && docName.get(row.documentId) ? ` · from ${docName.get(row.documentId)}` : "";
    out.push({
      kind: "lab_result",
      label: b.name,
      detail: `${b.valueText}${b.unit ? ` ${b.unit}` : ""}, ${b.rangeStatus} the lab's range${b.refText ? ` (${b.refText})` : ""}${b.observedOn ? `, ${b.observedOn}` : ""}${from}`,
    });
  }
  for (const reason of r.reasons) {
    if (reason.startsWith("your BMI") && bmi.status === "calculated") out.push({ kind: "calculated", label: "BMI (calculated)", detail: `${bmi.display}, from your confirmed height and weight. ${bmi.note}` });
    else if (reason.startsWith("your wearable data:")) out.push({ kind: "wearable", label: "Wearable data", detail: `${reason.replace("your wearable data: ", "")} (7-day average from your imported data)` });
    else if (reason === "matches one of your goals") out.push({ kind: "goal", label: "Your goal", detail: snap.profile.goals.join(", ") || "From your profile" });
    else if (reason === "relates to a symptom you mentioned") out.push({ kind: "symptom", label: "Something you told Clarity", detail: snap.symptoms.filter((s) => !s.resolvedOn).map((s) => s.description).slice(0, 2).join("; ") });
  }
  return out;
}

function whyFor(r: Recommendation): string {
  const useful = r.reasons.filter((x) => !x.startsWith("lowered") && !x.startsWith("you've done this"));
  if (r.id === "professional-review") return "A result outside your lab's printed range is worth going through with a professional. It isn't a diagnosis.";
  const text = useful
    .map((x) => x.replace(/^your wearable data: /, ""))
    .join("; ");
  return `Why this matters for you: ${text}. This is a general step linked to your data, not proof of a cause.`;
}

export function todaysThree(snap: Snapshot, measurements: PersonalMeasurements, today = new Date()): TodaysThree {
  const bmi = bmiFor(measurements, snap.profile.birthYear, today);
  const input = { ...recInputFrom(snap, null), bmi: bmi.status === "calculated" && bmi.group === "adult" ? { display: bmi.display, adultCategory: bmi.category } : null };
  const { primary, supporting } = recommend(input);
  // Only actions with a data-linked reason; the generic "keep going" fallback never counts.
  const ranked = [primary, ...supporting].filter((r) => r.id !== "general-maintain" && r.reasons.some((x) => !x.startsWith("lowered")));
  const actions: TodayAction[] = ranked.slice(0, MAX).map((r) => {
    const safety = r.id === "professional-review";
    return {
      id: r.id,
      title: r.title,
      step: r.detail,
      why: whyFor(r),
      evidence: evidenceFor(r, snap, bmi),
      category: r.category,
      safety,
      cta: safety ? { label: "Prepare for the appointment", href: "/app/doctor-summary" } : { label: "Add to my plan", href: "/app/plan" },
    };
  });
  const hasData = snap.biomarkers.length > 0 || snap.wearables.length > 0;
  return {
    actions,
    bmi,
    insufficient: actions.length
      ? null
      : hasData
        ? "Nothing in your data points to a specific step today. Your results so far don't call for a change, and Clarity won't invent one."
        : "There isn't enough information to personalise an action yet. Add a blood report or an Apple Health export to get started.",
  };
}
