import type { Biomarker, SymptomEntry, WearableMetric } from "@/lib/domain";
import { biomarkerHistories, type BiomarkerHistory } from "../biomarkers/intelligence";
import { parseReference } from "../biomarkers/range";

/**
 * Longitudinal change detection (M5.2). Deterministic, versioned, unit-safe.
 * It describes HOW MUCH something moved and whether that is larger than the variation it is
 * judged against. It never says whether a change is good or bad for health.
 * Methodology: docs/change-detection-methodology.md
 */

export const CHANGE_METHOD_VERSION = "change-detection-0.1";

export const CHANGE_RULES = {
  /** A lab change counts as notable if it moves at least this share of the lab's printed range width... */
  labRangeShare: 0.25,
  /** ...or, for a one-sided range, at least this share of the limit. */
  labOneSidedShare: 0.2,
  labStaleDays: 365,
  wearableWindowDays: 7,
  wearableMinDays: 5,
  wearableStaleDays: 14,
} as const;

export type LabChangeKind = "notable" | "small" | "crossed_range" | "not_comparable" | "single_measurement";

export interface LabChange {
  key: string;
  code: string | null;
  name: string;
  kind: LabChangeKind;
  /** Plain-language, non-judgemental description. */
  summary: string;
  from: { valueText: string; unit: string | null; observedOn: string | null } | null;
  to: { valueText: string; unit: string | null; observedOn: string | null };
  absolute: number | null;
  percent: number | null;
  /** The yardstick the change was judged against, stated explicitly. */
  basis: string;
  daysBetween: number | null;
  stale: boolean;
  history: BiomarkerHistory;
}

export interface WearableChange {
  metric: "steps" | "sleep_asleep" | "resting_heart_rate" | "hrv_sdnn";
  label: string;
  unit: string;
  kind: "notable" | "small" | "insufficient_data" | "stale";
  summary: string;
  recent: { mean: number; days: number; from: string; to: string } | null;
  previous: { mean: number; days: number; sd: number; from: string; to: string } | null;
  basis: string;
}

export interface ReportedEvent {
  kind: "symptom" | "goal_or_routine";
  on: string;
  title: string;
  source: "You told us";
}

export interface ChangeReport {
  methodVersion: string;
  asOf: string;
  labs: LabChange[];
  wearables: WearableChange[];
  events: ReportedEvent[];
}

const DAY = 86_400_000;
const days = (a: string, b: string) => Math.round((Date.parse(b.slice(0, 10)) - Date.parse(a.slice(0, 10))) / DAY);
const round = (n: number, dp = 1) => Math.round(n * 10 ** dp) / 10 ** dp;

/** Classifies the latest report-to-report change of one biomarker. */
export function classifyLabChange(h: BiomarkerHistory, rows: Biomarker[], asOf: string): LabChange {
  const latest = h.latest;
  const base = {
    key: h.key,
    code: h.code,
    name: h.name,
    to: { valueText: latest.valueText, unit: latest.unitAsReported, observedOn: latest.observedOn },
    stale: !!latest.observedOn && days(latest.observedOn, asOf) > CHANGE_RULES.labStaleDays,
    history: h,
  };
  if (h.points.length < 2) {
    return { ...base, kind: "single_measurement", summary: `Measured once (${latest.observedOn ?? "undated"}), so there's nothing to compare yet.`, from: null, absolute: null, percent: null, basis: "Needs at least two results.", daysBetween: null };
  }
  const prev = h.points[h.points.length - 2];
  const from = { valueText: prev.valueText, unit: prev.unitAsReported, observedOn: prev.observedOn };
  const between = prev.observedOn && latest.observedOn ? days(prev.observedOn, latest.observedOn) : null;
  if (!h.change) {
    return { ...base, kind: "not_comparable", summary: h.changeUnavailableReason ?? "These results can't be compared safely.", from, absolute: null, percent: null, basis: "Units differ or can't be converted safely.", daysBetween: between };
  }
  const c = h.change;
  const move = `${c.direction === "up" ? "Up" : c.direction === "down" ? "Down" : "No change"}${c.direction === "same" ? "" : ` ${round(Math.abs(c.absolute), 2)} ${c.unit}`}`;
  const span = `from ${prev.valueText} to ${latest.valueText} ${latest.unitAsReported ?? ""}`.trim();

  const inOut = (s: string) => (s === "above" || s === "below" ? "outside" : s === "within" ? "within" : null);
  if (inOut(prev.rangeStatus) && inOut(latest.rangeStatus) && inOut(prev.rangeStatus) !== inOut(latest.rangeStatus)) {
    return {
      ...base,
      kind: "crossed_range",
      summary: `${move} (${span}): moved ${inOut(latest.rangeStatus) === "outside" ? "outside" : "back within"} the lab's printed range.`,
      from,
      absolute: c.absolute,
      percent: c.percent,
      basis: "The result moved across the range printed by the lab.",
      daysBetween: between,
    };
  }

  // Yardstick: the lab's own range for the latest result, in the same unit as both values.
  const row = rows.find((r) => r.id === latest.biomarkerId);
  const ref = parseReference(row?.refText ?? latest.refText);
  const sameUnit = prev.unitAsReported === latest.unitAsReported && !prev.convertedFromOtherUnit && !latest.convertedFromOtherUnit;
  let notable = false;
  let basis: string;
  if (sameUnit && ref.low !== null && ref.high !== null && ref.high > ref.low) {
    const share = Math.abs(c.absolute) / (ref.high - ref.low);
    notable = share >= CHANGE_RULES.labRangeShare;
    basis = `Moved ${Math.round(share * 100)}% of the lab's range width (${ref.low}–${ref.high}); ${Math.round(CHANGE_RULES.labRangeShare * 100)}% or more counts as notable.`;
  } else if (sameUnit && (ref.low !== null || ref.high !== null)) {
    const limit = (ref.high ?? ref.low)!;
    const share = limit === 0 ? 0 : Math.abs(c.absolute) / Math.abs(limit);
    notable = share >= CHANGE_RULES.labOneSidedShare;
    basis = `Moved ${Math.round(share * 100)}% of the lab's limit (${limit}); ${Math.round(CHANGE_RULES.labOneSidedShare * 100)}% or more counts as notable.`;
  } else {
    return { ...base, kind: "not_comparable", summary: `${move} (${span}). There's no printed range in the same unit to judge whether that's more than normal variation.`, from, absolute: c.absolute, percent: c.percent, basis: "No usable lab range in the same unit.", daysBetween: between };
  }
  return {
    ...base,
    kind: notable ? "notable" : "small",
    summary: notable
      ? `${move} (${span}), a change larger than the variation Clarity treats as small.`
      : `${move} (${span}). A small change: lab and day-to-day variation alone can move a result this much.`,
    from,
    absolute: c.absolute,
    percent: c.percent,
    basis,
    daysBetween: between,
  };
}

const WEARABLES: { metric: WearableChange["metric"]; aggregation: WearableMetric["aggregation"]; label: string; unit: string; scale: (v: number) => number; dp: number }[] = [
  { metric: "sleep_asleep", aggregation: "sum", label: "Sleep", unit: "h a night", scale: (v) => v / 60, dp: 1 },
  { metric: "steps", aggregation: "sum", label: "Steps", unit: "a day", scale: (v) => v, dp: 0 },
  { metric: "resting_heart_rate", aggregation: "avg", label: "Resting heart rate", unit: "bpm", scale: (v) => v, dp: 0 },
  { metric: "hrv_sdnn", aggregation: "avg", label: "Heart rate variability", unit: "ms", scale: (v) => v, dp: 0 },
];

/** One value per day (an import beats the synthetic seed; larger sample count wins), up to asOf. */
export function dailyValues(wearables: WearableMetric[], metric: WearableMetric["metricType"], aggregation: WearableMetric["aggregation"], asOf: string) {
  const perDay = new Map<string, WearableMetric>();
  const rank = (w: WearableMetric) => (w.sourceFormat === "synthetic_seed" ? 0 : 1);
  for (const w of wearables) {
    if (w.metricType !== metric || w.aggregation !== aggregation || w.day > asOf) continue;
    const cur = perDay.get(w.day);
    if (!cur || rank(w) > rank(cur) || (rank(w) === rank(cur) && w.sampleCount > cur.sampleCount)) perDay.set(w.day, w);
  }
  return [...perDay.values()].sort((a, b) => a.day.localeCompare(b.day)).map((w) => ({ day: w.day, value: w.value }));
}

const mean = (xs: number[]) => xs.reduce((n, x) => n + x, 0) / xs.length;
const sd = (xs: number[]) => {
  const m = mean(xs);
  return Math.sqrt(xs.reduce((n, x) => n + (x - m) ** 2, 0) / (xs.length - 1));
};

/** Last 7 days vs the 7 before, judged against the person's own day-to-day spread. */
export function wearableChanges(wearables: WearableMetric[], asOf: string): WearableChange[] {
  return WEARABLES.map(({ metric, aggregation, label, unit, scale, dp }) => {
    const basis = `Average of the latest ${CHANGE_RULES.wearableWindowDays} days vs the ${CHANGE_RULES.wearableWindowDays} before (at least ${CHANGE_RULES.wearableMinDays} days in each). Notable only if the difference is larger than your usual day-to-day spread (1 standard deviation of the earlier week).`;
    const series = dailyValues(wearables, metric, aggregation, asOf);
    const latest = series.at(-1)?.day ?? null;
    if (!latest) return { metric, label, unit, kind: "insufficient_data", summary: "No data yet.", recent: null, previous: null, basis };
    const end = Date.parse(latest);
    const inWindow = (from: number, to: number) => series.filter((p) => Date.parse(p.day) > end - to * DAY && Date.parse(p.day) <= end - from * DAY);
    const recent = inWindow(0, CHANGE_RULES.wearableWindowDays);
    const previous = inWindow(CHANGE_RULES.wearableWindowDays, CHANGE_RULES.wearableWindowDays * 2);
    const describe = (xs: typeof series) => ({ mean: round(scale(mean(xs.map((p) => p.value))), dp), days: xs.length, from: xs[0].day, to: xs.at(-1)!.day });
    const r = recent.length ? describe(recent) : null;
    const p = previous.length >= 2 ? { ...describe(previous), sd: round(scale(sd(previous.map((x) => x.value))), dp + 1) } : null;
    if (days(latest, asOf) > CHANGE_RULES.wearableStaleDays) {
      return { metric, label, unit, kind: "stale", summary: `Latest data is from ${latest}, more than ${CHANGE_RULES.wearableStaleDays} days ago, so it isn't described as a current change.`, recent: r, previous: p, basis };
    }
    if (recent.length < CHANGE_RULES.wearableMinDays || previous.length < CHANGE_RULES.wearableMinDays) {
      return { metric, label, unit, kind: "insufficient_data", summary: `Needs at least ${CHANGE_RULES.wearableMinDays} days in each of the last two weeks (has ${recent.length} and ${previous.length}).`, recent: r, previous: p, basis };
    }
    const diff = r!.mean - p!.mean;
    // Same precision as the metric (whole steps and beats, tenths of an hour), with thousands separators.
    const show = (n: number) => round(n, dp).toLocaleString("en-GB");
    const notable = Math.abs(diff) > p!.sd && p!.sd > 0;
    const dir = diff > 0 ? "higher" : diff < 0 ? "lower" : "the same";
    return {
      metric,
      label,
      unit,
      kind: notable ? "notable" : "small",
      summary: notable
        ? `${label} averaged ${show(r!.mean)} ${unit} this week, ${show(Math.abs(diff))} ${dir} than the week before (${show(p!.mean)}), more than your usual day-to-day spread (±${show(p!.sd)}).`
        : `${label} averaged ${show(r!.mean)} ${unit}, close to the week before (${show(p!.mean)}); the difference is within your usual day-to-day spread (±${show(p!.sd)}).`,
      recent: r,
      previous: p,
      basis,
    };
  });
}

export function detectChanges(input: { biomarkers: Biomarker[]; wearables: WearableMetric[]; symptoms: SymptomEntry[]; notes?: { kind: string; title: string; detail?: unknown; occurredAt: string }[] }, asOf: string): ChangeReport {
  const day = asOf.slice(0, 10);
  const labs = biomarkerHistories(input.biomarkers)
    .map((h) => classifyLabChange(h, input.biomarkers, day))
    .sort((a, b) => order[a.kind] - order[b.kind] || a.name.localeCompare(b.name));
  const events: ReportedEvent[] = [
    ...input.symptoms.filter((s) => s.startedOn).map((s) => ({ kind: "symptom" as const, on: s.startedOn!, title: `Noted: ${s.description}`, source: "You told us" as const })),
    ...(input.notes ?? [])
      .filter((n) => n.kind.startsWith("goal_") || n.kind.startsWith("routine_"))
      .map((n) => {
        const summary = (n.detail as { summary?: string } | undefined)?.summary;
        return { kind: "goal_or_routine" as const, on: n.occurredAt.slice(0, 10), title: summary ? `${n.title}: ${summary}` : n.title, source: "You told us" as const };
      }),
  ].sort((a, b) => b.on.localeCompare(a.on));
  return { methodVersion: CHANGE_METHOD_VERSION, asOf: day, labs, wearables: wearableChanges(input.wearables, day), events };
}

const order: Record<LabChangeKind, number> = { crossed_range: 0, notable: 1, small: 2, not_comparable: 3, single_measurement: 4 };
