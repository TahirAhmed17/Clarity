import type { ActionHistoryEntry, Biomarker, HealthDocument, WearableMetric } from "@/lib/domain";
import { getDefinition, toCanonical } from "../biomarkers/definitions";
import { rangeStatus } from "../biomarkers/range";

/**
 * Clarity Score: an EXPERIMENTAL overall overview of the health information Clarity holds.
 * Deterministic and versioned; the AI never calculates it. Methodology: docs/clarity-score-methodology.md.
 *
 * Three layers stay separate:
 *   A. measurements (biomarkers, wearable days, action outcomes) — passed in unchanged
 *   B. domain calculations — one rule per domain, each with a minimum amount of data
 *   C. the composite — a weighted mean over the domains that could be calculated
 * Missing data is never treated as zero, normal or average: a domain without enough data is
 * "unavailable" and is left out of the composite, and coverage says how much was left out.
 */

export const METHODOLOGY_VERSION = "clarity-score-0.1-experimental";
export const EXPERIMENTAL_LABEL = "Experimental overall health overview — not a diagnosis.";

export type DomainId = "metabolic" | "organ_systems" | "clinical" | "sleep_recovery" | "activity" | "lifestyle";
export type DomainStatus = "scored" | "insufficient_data" | "stale" | "not_scored";

export interface DomainInput {
  label: string;
  value: string;
  detail?: string;
  /** Contribution of this input to the domain, 0–1 (lab results only). */
  credit?: number;
}

export interface ScoreDomain {
  id: DomainId;
  name: string;
  /** Weight in the composite (0 = shown but never scored). */
  weight: number;
  status: DomainStatus;
  score: number | null;
  /** One sentence: how this domain is calculated. */
  rule: string;
  /** Why it was or wasn't scored. */
  reason: string;
  inputs: DomainInput[];
  /** Latest date of the data used (ISO day), for freshness. */
  latestDataOn: string | null;
}

export interface FlaggedResult {
  code: string | null;
  name: string;
  valueText: string;
  unit: string | null;
  refText: string | null;
  status: "above" | "below";
  observedOn: string | null;
  previous: { valueText: string; observedOn: string | null } | null;
  source: string;
  correctedByUser: boolean;
}

export interface ClarityScoreResult {
  score: number | null;
  status: "available" | "insufficient_data";
  methodologyVersion: string;
  experimental: true;
  experimentalLabel: string;
  domains: ScoreDomain[];
  coverage: {
    availableDomains: number;
    totalDomains: number;
    /** Share of the scorable weight that could be calculated, 0–1. */
    weightCovered: number;
    confidence: "high" | "moderate" | "low";
    missingInputs: string[];
    excludedInputs: string[];
  };
  /** Shown independently of the score, always. */
  flagged: FlaggedResult[];
  calculatedAt: string;
  sourceSnapshotId: string;
}

export interface ScoreInput {
  biomarkers: Biomarker[];
  wearables: WearableMetric[];
  history: Pick<ActionHistoryEntry, "outcome" | "createdAt" | "actionTitle">[];
  documents?: Pick<HealthDocument, "id" | "originalFilename">[];
}

// ---- Rules (versioned with METHODOLOGY_VERSION) ----
export const RULES = {
  labStaleDays: 365,
  wearableStaleDays: 14,
  minLabResultsPerDomain: 2,
  minNightsForSleep: 5,
  minOutcomesForLifestyle: 3,
  lifestyleWindowDays: 14,
  /** Outside the lab range by up to this share of the limit = partial credit. */
  nearLimitShare: 0.1,
  sleepTargetHours: 7,
  /** Points lost per hour of average sleep below the target. */
  sleepPointsPerHourBelow: 25,
  minWeightCovered: 0.5,
} as const;

const DOMAIN_DEFS: { id: DomainId; name: string; weight: number }[] = [
  { id: "metabolic", name: "Metabolic and heart markers", weight: 25 },
  { id: "organ_systems", name: "Organ system markers", weight: 25 },
  { id: "clinical", name: "Other lab markers", weight: 15 },
  { id: "sleep_recovery", name: "Sleep and recovery", weight: 20 },
  { id: "activity", name: "Physical activity", weight: 0 },
  { id: "lifestyle", name: "Plan follow-through", weight: 15 },
];

const LAB_DOMAIN_SYSTEMS: Record<"metabolic" | "organ_systems", string[]> = {
  metabolic: ["metabolic", "cardiovascular"],
  organ_systems: ["liver", "kidneys", "thyroid", "blood"],
};

const DAY = 86_400_000;
const daysBetween = (fromIso: string, toIso: string) => Math.floor((Date.parse(toIso.slice(0, 10)) - Date.parse(fromIso.slice(0, 10))) / DAY);

/** Lab domain for a recognised biomarker, by its PRIMARY system (so no result counts twice). */
export function labDomainFor(code: string | null): "metabolic" | "organ_systems" | "clinical" | null {
  const def = getDefinition(code);
  if (!def) return null;
  const primary = def.systems.find((s) => s.role === "primary")?.system;
  if (primary && LAB_DOMAIN_SYSTEMS.metabolic.includes(primary)) return "metabolic";
  if (primary && LAB_DOMAIN_SYSTEMS.organ_systems.includes(primary)) return "organ_systems";
  return "clinical";
}

/** Credit for one lab result against ITS OWN lab's printed range: 1 within, 0.5 just outside, 0 further out. */
export function labCredit(value: number, low: number | null, high: number | null): number | null {
  const st = rangeStatus(value, low, high);
  if (st === "within") return 1;
  if (st === "no_range" || st === "not_numeric") return null;
  const limit = st === "above" ? high! : low!;
  const gap = Math.abs(value - limit);
  const share = limit === 0 ? Infinity : gap / Math.abs(limit);
  return share <= RULES.nearLimitShare ? 0.5 : 0;
}

/** Stable, non-cryptographic hash (FNV-1a) of the inputs, so identical inputs share an id. */
function fingerprint(value: unknown): string {
  const s = JSON.stringify(value);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return `snap-${(h >>> 0).toString(16).padStart(8, "0")}`;
}

function latestPerMarker(rows: Biomarker[], asOf: string) {
  const byKey = new Map<string, Biomarker[]>();
  for (const b of rows) {
    if (!b.observedOn || b.observedOn > asOf) continue;
    const key = b.code ?? `name:${b.nameAsReported.toLowerCase()}`;
    byKey.set(key, [...(byKey.get(key) ?? []), b]);
  }
  return [...byKey.values()].map((list) => {
    list.sort((a, b) => (a.observedOn ?? "").localeCompare(b.observedOn ?? "") || a.id.localeCompare(b.id));
    const latest = list[list.length - 1];
    const prev = [...list].reverse().find((b) => b.observedOn! < latest.observedOn! && b.unitAsReported === latest.unitAsReported) ?? null;
    return { latest, prev };
  });
}

/** One value per metric per day (user imports beat synthetic seed; larger sample count wins). */
function dailySeries(wearables: WearableMetric[], metric: WearableMetric["metricType"], aggregation: WearableMetric["aggregation"], asOf: string) {
  const perDay = new Map<string, WearableMetric>();
  const rank = (w: WearableMetric) => (w.sourceFormat === "synthetic_seed" ? 0 : 1);
  for (const w of wearables) {
    if (w.metricType !== metric || w.aggregation !== aggregation || w.day > asOf) continue;
    const cur = perDay.get(w.day);
    if (!cur || rank(w) > rank(cur) || (rank(w) === rank(cur) && w.sampleCount > cur.sampleCount)) perDay.set(w.day, w);
  }
  return [...perDay.values()].sort((a, b) => a.day.localeCompare(b.day));
}

const fmt = (n: number, dp = 1) => (Math.round(n * 10 ** dp) / 10 ** dp).toLocaleString("en-GB");

/**
 * Calculates the score as of a given day (ISO date). Pure: the same input and `asOf` always give
 * the same result. Records dated after `asOf` are ignored.
 */
export function calculateClarityScore(input: ScoreInput, asOf: string): ClarityScoreResult {
  const day = asOf.slice(0, 10);
  const docName = new Map((input.documents ?? []).map((d) => [d.id, d.originalFilename]));
  const missingInputs: string[] = [];
  const excludedInputs: string[] = [];
  const domains = new Map<DomainId, ScoreDomain>(
    DOMAIN_DEFS.map((d) => [d.id, { ...d, status: "insufficient_data" as DomainStatus, score: null, rule: "", reason: "", inputs: [], latestDataOn: null }]),
  );

  // ---- A + B: lab domains ----
  const markers = latestPerMarker(input.biomarkers, day);
  const undated = input.biomarkers.filter((b) => !b.observedOn).length;
  if (undated) excludedInputs.push(`${undated} lab result${undated === 1 ? "" : "s"} without a collection date`);
  const flagged: FlaggedResult[] = [];
  const labCredits: Record<"metabolic" | "organ_systems" | "clinical", { credit: number; on: string; input: DomainInput }[]> = { metabolic: [], organ_systems: [], clinical: [] };

  for (const { latest: b, prev } of markers) {
    const st = rangeStatus(b.valueNumeric, b.refLow, b.refHigh);
    if (st === "above" || st === "below") {
      flagged.push({
        code: b.code,
        name: b.nameAsReported,
        valueText: b.valueText,
        unit: b.unitAsReported,
        refText: b.refText,
        status: st,
        observedOn: b.observedOn,
        previous: prev ? { valueText: prev.valueText, observedOn: prev.observedOn } : null,
        source: b.source === "user_provided" ? "Corrected by you" : b.documentId && docName.get(b.documentId) ? `From ${docName.get(b.documentId)}` : b.source === "synthetic_seed" ? "Synthetic demo data" : "From your records",
        correctedByUser: !!b.correction,
      });
    }
    const domain = labDomainFor(b.code);
    if (!domain) {
      excludedInputs.push(`${b.nameAsReported}: not in Clarity's biomarker library`);
      continue;
    }
    if (b.valueNumeric === null) {
      excludedInputs.push(`${b.nameAsReported}: reported as "${b.valueText}", not an exact number`);
      continue;
    }
    if (b.unitAsReported) {
      const c = toCanonical(b.code, b.valueNumeric, b.unitAsReported);
      const def = getDefinition(b.code)!;
      if (c.ok && (c.value < def.plausible.min || c.value > def.plausible.max)) {
        excludedInputs.push(`${b.nameAsReported}: ${b.valueText} ${b.unitAsReported} looks implausible`);
        continue;
      }
    }
    const credit = labCredit(b.valueNumeric, b.refLow, b.refHigh);
    if (credit === null) {
      excludedInputs.push(`${b.nameAsReported}: no usable lab range`);
      continue;
    }
    if (daysBetween(b.observedOn!, day) > RULES.labStaleDays) {
      excludedInputs.push(`${b.nameAsReported}: older than ${RULES.labStaleDays} days (${b.observedOn})`);
      continue;
    }
    labCredits[domain].push({
      credit,
      on: b.observedOn!,
      input: {
        label: b.nameAsReported,
        value: `${b.valueText}${b.unitAsReported ? ` ${b.unitAsReported}` : ""}`,
        detail: `${st === "within" ? "Within" : st === "above" ? "Above" : "Below"} the lab's range${b.refText ? ` (${b.refText})` : ""}, ${b.observedOn}`,
        credit,
      },
    });
  }

  for (const id of ["metabolic", "organ_systems", "clinical"] as const) {
    const d = domains.get(id)!;
    const list = labCredits[id];
    d.rule =
      id === "clinical"
        ? "Supported lab results not tied to a single body system (for example vitamins and inflammation markers): 1 point within your lab's range, ½ just outside it (within 10% of the limit), 0 further out; averaged and scaled to 100."
        : `Supported lab results whose main system is ${LAB_DOMAIN_SYSTEMS[id].join(" or ")}: 1 point within your lab's range, ½ just outside it (within 10% of the limit), 0 further out; averaged and scaled to 100.`;
    d.inputs = list.map((x) => x.input);
    d.latestDataOn = list.length ? list.map((x) => x.on).sort().at(-1)! : null;
    if (list.length < RULES.minLabResultsPerDomain) {
      d.status = "insufficient_data";
      d.reason = list.length ? `Only ${list.length} usable result; at least ${RULES.minLabResultsPerDomain} are needed.` : "No usable results for this group yet.";
      missingInputs.push(`${d.name}: at least ${RULES.minLabResultsPerDomain} lab results with a printed range`);
    } else {
      d.status = "scored";
      d.score = Math.round((100 * list.reduce((n, x) => n + x.credit, 0)) / list.length);
      const outside = list.filter((x) => x.credit < 1).length;
      d.reason = `${list.length} results, ${outside} outside the lab's range.`;
    }
  }

  // ---- Sleep and recovery: average sleep vs the adult guidance of at least 7 hours ----
  {
    const d = domains.get("sleep_recovery")!;
    d.rule = `Average nightly sleep over the last 7 recorded nights: 100 at ${RULES.sleepTargetHours}+ hours (MedlinePlus and NHLBI adult guidance), minus ${RULES.sleepPointsPerHourBelow} points per hour below. HRV and resting heart rate are shown but not scored: they are individual and have no universal target.`;
    const sleep = dailySeries(input.wearables, "sleep_asleep", "sum", day).slice(-7);
    const latest = sleep.at(-1)?.day ?? null;
    d.latestDataOn = latest;
    const hrv = dailySeries(input.wearables, "hrv_sdnn", "avg", day).slice(-7);
    const rhr = dailySeries(input.wearables, "resting_heart_rate", "avg", day).slice(-7);
    const avg = (xs: WearableMetric[]) => xs.reduce((n, w) => n + w.value, 0) / xs.length;
    if (hrv.length) d.inputs.push({ label: "Heart rate variability (shown, not scored)", value: `${fmt(avg(hrv), 0)} ms`, detail: `${hrv.length}-day average` });
    if (rhr.length) d.inputs.push({ label: "Resting heart rate (shown, not scored)", value: `${fmt(avg(rhr), 0)} bpm`, detail: `${rhr.length}-day average` });
    if (!latest) {
      d.reason = "No sleep data yet.";
      missingInputs.push("Sleep: at least 5 nights from a wearable export");
    } else if (daysBetween(latest, day) > RULES.wearableStaleDays) {
      d.status = "stale";
      d.reason = `Last sleep data is from ${latest}, more than ${RULES.wearableStaleDays} days ago, so it isn't scored.`;
      d.inputs.unshift({ label: "Sleep (stale)", value: `${fmt(avg(sleep) / 60)} h`, detail: `average of ${sleep.length} nights up to ${latest}` });
      excludedInputs.push(`Sleep data older than ${RULES.wearableStaleDays} days (last ${latest})`);
    } else if (sleep.length < RULES.minNightsForSleep) {
      d.reason = `Only ${sleep.length} nights recorded; at least ${RULES.minNightsForSleep} are needed.`;
      missingInputs.push(`Sleep: at least ${RULES.minNightsForSleep} recent nights`);
    } else {
      const hours = avg(sleep) / 60;
      d.status = "scored";
      d.score = Math.max(0, Math.min(100, Math.round(100 - Math.max(0, RULES.sleepTargetHours - hours) * RULES.sleepPointsPerHourBelow)));
      d.reason = `Average ${fmt(hours)} hours over ${sleep.length} nights.`;
      d.inputs.unshift({ label: "Average sleep", value: `${fmt(hours)} h`, detail: `${sleep.length} nights up to ${latest}` });
    }
  }

  // ---- Physical activity: measured, deliberately not scored in this version ----
  {
    const d = domains.get("activity")!;
    d.status = "not_scored";
    d.rule = "Shown, not scored: activity guidance is given in active minutes, and Clarity doesn't yet hold a verified daily step target suited to you.";
    const steps = dailySeries(input.wearables, "steps", "sum", day).slice(-7);
    d.latestDataOn = steps.at(-1)?.day ?? null;
    if (steps.length) {
      const stale = daysBetween(steps.at(-1)!.day, day) > RULES.wearableStaleDays;
      d.inputs.push({ label: stale ? "Steps (stale)" : "Steps", value: `${fmt(steps.reduce((n, w) => n + w.value, 0) / steps.length, 0)} a day`, detail: `average of ${steps.length} days up to ${steps.at(-1)!.day}` });
      d.reason = "Your steps are shown for context but don't change the score.";
    } else d.reason = "No activity data yet. It wouldn't change the score in this version.";
  }

  // ---- Plan follow-through: completed vs skipped steps you recorded in the last 14 days ----
  {
    const d = domains.get("lifestyle")!;
    d.rule = `Of the plan steps you marked done or skipped in the last ${RULES.lifestyleWindowDays} days, the share marked done, scaled to 100. Steps you haven't marked don't count either way.`;
    const recent = input.history.filter((h) => {
      const on = h.createdAt.slice(0, 10);
      return on <= day && daysBetween(on, day) < RULES.lifestyleWindowDays;
    });
    d.latestDataOn = recent.map((h) => h.createdAt.slice(0, 10)).sort().at(-1) ?? null;
    const done = recent.filter((h) => h.outcome === "completed").length;
    d.inputs = [{ label: "Steps marked done", value: String(done) }, { label: "Steps skipped", value: String(recent.length - done) }];
    if (recent.length < RULES.minOutcomesForLifestyle) {
      d.reason = `${recent.length} recorded step${recent.length === 1 ? "" : "s"}; at least ${RULES.minOutcomesForLifestyle} are needed.`;
      missingInputs.push(`Plan follow-through: mark at least ${RULES.minOutcomesForLifestyle} plan steps done or skipped`);
    } else {
      d.status = "scored";
      d.score = Math.round((100 * done) / recent.length);
      d.reason = `${done} of ${recent.length} recorded steps done.`;
    }
  }

  // ---- C: composite over the domains that could be calculated (weights renormalised) ----
  const all = [...domains.values()];
  const scorable = all.filter((d) => d.weight > 0);
  const scored = scorable.filter((d) => d.status === "scored");
  const totalWeight = scorable.reduce((n, d) => n + d.weight, 0);
  const coveredWeight = scored.reduce((n, d) => n + d.weight, 0);
  const weightCovered = Math.round((coveredWeight / totalWeight) * 100) / 100;
  const hasLab = scored.some((d) => d.id === "metabolic" || d.id === "organ_systems" || d.id === "clinical");
  const available = hasLab && weightCovered >= RULES.minWeightCovered;
  const score = available ? Math.round(scored.reduce((n, d) => n + d.weight * d.score!, 0) / coveredWeight) : null;

  const statusOrder: Record<FlaggedResult["status"], number> = { above: 0, below: 0 };
  flagged.sort((a, b) => statusOrder[a.status] - statusOrder[b.status] || a.name.localeCompare(b.name));

  return {
    score,
    status: available ? "available" : "insufficient_data",
    methodologyVersion: METHODOLOGY_VERSION,
    experimental: true,
    experimentalLabel: EXPERIMENTAL_LABEL,
    domains: all,
    coverage: {
      availableDomains: scored.length,
      totalDomains: scorable.length,
      weightCovered,
      confidence: !available ? "low" : weightCovered >= 0.8 ? "high" : "moderate",
      missingInputs,
      excludedInputs,
    },
    flagged,
    calculatedAt: day,
    sourceSnapshotId: fingerprint({
      v: METHODOLOGY_VERSION,
      day,
      b: input.biomarkers.map((b) => [b.id, b.valueText, b.unitAsReported, b.refText, b.observedOn, b.source]).sort(),
      w: input.wearables.map((w) => [w.metricType, w.aggregation, w.day, w.value, w.sourceFormat, w.sampleCount]).sort(),
      h: input.history.map((h) => [h.outcome, h.createdAt]).sort(),
    }),
  };
}

export interface ScoreTrend {
  status: "available" | "insufficient_history";
  points: { date: string; score: number | null }[];
  note: string;
  methodologyVersion: string;
}

/**
 * Seven-day trend, RECALCULATED today with the current methodology from records dated on or
 * before each day. It is not a record of scores shown at the time, and says so.
 */
export function scoreTrend(input: ScoreInput, asOf: string, days = 7): ScoreTrend {
  const end = Date.parse(asOf.slice(0, 10));
  const points = Array.from({ length: days }, (_, i) => {
    const date = new Date(end - (days - 1 - i) * DAY).toISOString().slice(0, 10);
    return { date, score: calculateClarityScore(input, date).score };
  });
  const known = points.filter((p) => p.score !== null).length;
  return {
    status: known >= 2 ? "available" : "insufficient_history",
    points,
    note:
      known >= 2
        ? `Recalculated today with ${METHODOLOGY_VERSION} from records dated on or before each day. These aren't scores recorded at the time.`
        : "Not enough history yet: a trend needs a score on at least 2 of the last 7 days.",
    methodologyVersion: METHODOLOGY_VERSION,
  };
}

/** Days in the last 7 with at least one completed plan step. A rest day never resets anything. */
export function activeDays(history: ScoreInput["history"], asOf: string, days = 7) {
  const day = asOf.slice(0, 10);
  const set = new Set(history.filter((h) => h.outcome === "completed").map((h) => h.createdAt.slice(0, 10)).filter((d) => d <= day && daysBetween(d, day) < days));
  return set.size;
}
