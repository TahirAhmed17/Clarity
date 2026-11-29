import type { WearableMetric } from "@/lib/domain";
import { dailyValues } from "./changes";

/**
 * Candidate relationships between the person's own daily signals (M5.3).
 * Deterministic statistics only: Spearman rank correlation on day-aligned pairs, a seeded
 * permutation test, and a Bonferroni correction across the pairs tested. Results describe
 * ASSOCIATION during a period, never causation. Methodology: docs/correlation-methodology.md
 */

export const CORRELATION_METHOD_VERSION = "correlation-0.1";

export const CORRELATION_RULES = {
  minPairs: 14,
  permutations: 2000,
  alpha: 0.05,
  /** |rho| below this is never reported as a relationship, even if "significant". */
  minAbsRho: 0.3,
  seed: 20261129,
} as const;

type Metric = Extract<WearableMetric["metricType"], "sleep_asleep" | "resting_heart_rate" | "hrv_sdnn" | "steps">;

interface PairDef {
  id: string;
  x: { metric: Metric; aggregation: WearableMetric["aggregation"]; label: string };
  y: { metric: Metric; aggregation: WearableMetric["aggregation"]; label: string };
  /** y is taken this many days after x (1 = the next day). */
  lagDays: 0 | 1;
  /** Sentence fragments for the two directions; filled in by the statement builder. */
  more: string;
  /** Evidence notes on the general topic (published guidance, shown separately from the person's data). */
  evidenceIds: string[];
}

export const PAIRS: PairDef[] = [
  { id: "sleep-next-rhr", x: { metric: "sleep_asleep", aggregation: "sum", label: "sleep" }, y: { metric: "resting_heart_rate", aggregation: "avg", label: "next-day resting heart rate" }, lagDays: 1, more: "nights with more sleep", evidenceIds: ["mp-healthy-sleep-1", "nhlbi-sleep-1"] },
  { id: "sleep-next-hrv", x: { metric: "sleep_asleep", aggregation: "sum", label: "sleep" }, y: { metric: "hrv_sdnn", aggregation: "avg", label: "next-day heart rate variability" }, lagDays: 1, more: "nights with more sleep", evidenceIds: ["mp-healthy-sleep-1", "nhlbi-sleep-1"] },
  { id: "steps-same-sleep", x: { metric: "steps", aggregation: "sum", label: "steps" }, y: { metric: "sleep_asleep", aggregation: "sum", label: "sleep that night" }, lagDays: 0, more: "days with more steps", evidenceIds: ["who-physical-activity-1", "mp-healthy-sleep-2"] },
  { id: "steps-same-rhr", x: { metric: "steps", aggregation: "sum", label: "steps" }, y: { metric: "resting_heart_rate", aggregation: "avg", label: "resting heart rate" }, lagDays: 0, more: "days with more steps", evidenceIds: ["who-physical-activity-1"] },
];

export interface CorrelationResult {
  id: string;
  xLabel: string;
  yLabel: string;
  lagDays: number;
  n: number;
  period: { from: string; to: string } | null;
  rho: number | null;
  /** Permutation p-value, then Bonferroni-adjusted across all pairs tested. */
  p: number | null;
  pAdjusted: number | null;
  strength: "weak" | "moderate" | "strong" | null;
  status: "candidate" | "no_clear_relationship" | "insufficient_data";
  /** Non-causal by construction. */
  statement: string;
  evidenceIds: string[];
}

export interface CorrelationReport {
  methodVersion: string;
  results: CorrelationResult[];
  /** What wasn't analysed and why (e.g. lab results with too few repeats). */
  notAnalysed: string[];
  note: string;
}

/** Average ranks (ties share the mean rank). */
export function ranks(xs: number[]): number[] {
  const idx = xs.map((v, i) => [v, i] as const).sort((a, b) => a[0] - b[0]);
  const out = new Array<number>(xs.length);
  for (let i = 0; i < idx.length; ) {
    let j = i;
    while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++;
    const r = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) out[idx[k][1]] = r;
    i = j + 1;
  }
  return out;
}

function pearson(a: number[], b: number[]) {
  const n = a.length;
  const ma = a.reduce((s, x) => s + x, 0) / n;
  const mb = b.reduce((s, x) => s + x, 0) / n;
  let num = 0;
  let da = 0;
  let db = 0;
  for (let i = 0; i < n; i++) {
    num += (a[i] - ma) * (b[i] - mb);
    da += (a[i] - ma) ** 2;
    db += (b[i] - mb) ** 2;
  }
  return da === 0 || db === 0 ? null : num / Math.sqrt(da * db);
}

export function spearman(x: number[], y: number[]): number | null {
  if (x.length !== y.length || x.length < 3) return null;
  return pearson(ranks(x), ranks(y));
}

function mulberry32(seed: number) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/** Two-sided permutation p-value for Spearman's rho (seeded, so deterministic). */
export function permutationP(x: number[], y: number[], observed: number, permutations: number = CORRELATION_RULES.permutations, seed: number = CORRELATION_RULES.seed) {
  const rand = mulberry32(seed);
  const rx = ranks(x);
  const ry = ranks(y);
  let extreme = 0;
  const shuffled = [...ry];
  for (let p = 0; p < permutations; p++) {
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    const r = pearson(rx, shuffled);
    if (r !== null && Math.abs(r) >= Math.abs(observed) - 1e-12) extreme++;
  }
  return (extreme + 1) / (permutations + 1);
}

const strengthOf = (rho: number): CorrelationResult["strength"] => (Math.abs(rho) >= 0.5 ? "strong" : Math.abs(rho) >= 0.3 ? "moderate" : "weak");

function shiftDay(day: string, by: number) {
  return new Date(Date.parse(day) + by * 86_400_000).toISOString().slice(0, 10);
}

/** Builds the sentence for a result. Only these templates are used, and none implies cause. */
export function statementFor(def: PairDef, r: Pick<CorrelationResult, "status" | "rho" | "n" | "period">) {
  const period = r.period ? ` between ${r.period.from} and ${r.period.to}` : "";
  if (r.status === "insufficient_data") return `Not enough matching days to look at ${def.x.label} and ${def.y.label} together (has ${r.n}, needs at least ${CORRELATION_RULES.minPairs}).`;
  if (r.status === "no_clear_relationship") return `No clear pattern between ${def.x.label} and ${def.y.label} over ${r.n} days${period}.`;
  const dir = r.rho! > 0 ? "higher" : "lower";
  return `Over ${r.n} days${period}, ${def.more} tended to come with ${dir} ${def.y.label} (Spearman ρ = ${r.rho!.toFixed(2)}). This is a pattern in your own data during that period, not evidence that one causes the other.`;
}

/** Words that would turn an association into a causal claim. Used by tests and as a guard. */
export const CAUSAL_PATTERN = /\b(caus(e|es|ed|ing)|because of|leads? to|led to|results? in|due to|drives?|makes? you|improv(e|es|ed) your|so that)\b/i;

export function correlate(wearables: WearableMetric[], asOf: string, labRepeats: { name: string; count: number }[] = []): CorrelationReport {
  const day = asOf.slice(0, 10);
  const raw = PAIRS.map((def) => {
    const xs = new Map(dailyValues(wearables, def.x.metric, def.x.aggregation, day).map((p) => [p.day, p.value]));
    const ys = new Map(dailyValues(wearables, def.y.metric, def.y.aggregation, day).map((p) => [p.day, p.value]));
    const pairs = [...xs.entries()].flatMap(([d, xv]) => {
      const yv = ys.get(shiftDay(d, def.lagDays));
      return yv === undefined ? [] : [{ d, x: xv, y: yv }];
    });
    return { def, pairs };
  });
  const tested = raw.filter((r) => r.pairs.length >= CORRELATION_RULES.minPairs).length || 1;

  const results = raw.map(({ def, pairs }): CorrelationResult => {
    const n = pairs.length;
    const period = n ? { from: pairs[0].d, to: pairs[n - 1].d } : null;
    const base = { id: def.id, xLabel: def.x.label, yLabel: def.y.label, lagDays: def.lagDays, n, period, evidenceIds: def.evidenceIds };
    if (n < CORRELATION_RULES.minPairs) {
      const r = { ...base, rho: null, p: null, pAdjusted: null, strength: null, status: "insufficient_data" as const };
      return { ...r, statement: statementFor(def, r) };
    }
    const x = pairs.map((p) => p.x);
    const y = pairs.map((p) => p.y);
    const rho = spearman(x, y);
    if (rho === null) {
      const r = { ...base, rho: null, p: null, pAdjusted: null, strength: null, status: "no_clear_relationship" as const };
      return { ...r, statement: statementFor(def, r) };
    }
    const p = permutationP(x, y, rho);
    const pAdjusted = Math.min(1, p * tested);
    const candidate = pAdjusted < CORRELATION_RULES.alpha && Math.abs(rho) >= CORRELATION_RULES.minAbsRho;
    const r = { ...base, rho: Math.round(rho * 100) / 100, p: Math.round(p * 1000) / 1000, pAdjusted: Math.round(pAdjusted * 1000) / 1000, strength: strengthOf(rho), status: candidate ? ("candidate" as const) : ("no_clear_relationship" as const) };
    return { ...r, statement: statementFor(def, r) };
  });

  return {
    methodVersion: CORRELATION_METHOD_VERSION,
    results,
    notAnalysed: labRepeats.length
      ? [`Lab results aren't correlated: the most any result has been measured is ${Math.max(...labRepeats.map((l) => l.count)) === 1 ? "once" : `${Math.max(...labRepeats.map((l) => l.count))} times`}, and at least ${CORRELATION_RULES.minPairs} paired measurements are needed.`]
      : ["Lab results aren't correlated: there aren't enough repeated measurements."],
    note: "Patterns come from your own daily data and show things that moved together, not why. Published guidance on each topic is listed separately.",
  };
}
