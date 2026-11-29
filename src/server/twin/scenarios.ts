import { evidenceRefs } from "../evidence/refs";
import type { DigitalHealthTwin } from "./digital-twin";

/**
 * Scenario exploration (M6.4 foundation, expanded in M7.3). Educational "what if" views that keep
 * these visibly separate:
 *   observed    — what the person's own records show (with the exact records used and freshness)
 *   assumption  — the hypothetical change, stated explicitly and adjustable
 *   size        — descriptive arithmetic about the BEHAVIOUR (e.g. minutes a week), never about outcomes
 *   evidence    — what curated published sources say (general, not personal)
 *   uncertainty — why no individual outcome can be stated
 *   not predicted — no forecast of any health number, ever
 */

export const SCENARIO_VERSION = "scenarios-0.2";

export interface ScenarioParameter {
  label: string;
  unit: string;
  options: number[];
  defaultValue: number;
}

export interface ScenarioView {
  id: string;
  title: string;
  theme: string;
  parameter: ScenarioParameter;
  value: number;
  assumption: string;
  observed: { label: string; value: string; source: string; stale: boolean }[];
  dataUsed: string[];
  size: string | null;
  observedAssociations: string[];
  evidence: ReturnType<typeof evidenceRefs>;
  watch: string[];
  uncertainty: string[];
  causation: string;
  notPredicted: string;
}

const NOT_PREDICTED =
  "Clarity doesn't predict how your numbers would change. Effects differ from person to person, and this isn't a forecast or a recommendation to change treatment.";
const CAUSATION =
  "Published sources describe what's generally recommended or what tends to go together in groups of people. That doesn't show what would happen for you, and patterns in your own data are associations, not causes.";

interface ScenarioDef {
  id: string;
  title: string;
  theme: string;
  parameter: ScenarioParameter;
  assumption: (v: number) => string;
  size: (twin: DigitalHealthTwin, v: number) => string | null;
  evidenceIds: string[];
  watch: string[];
  wearables: string[];
  biomarkers: string[];
  uncertainty: string[];
}

const fmt = (n: number, dp = 1) => (Math.round(n * 10 ** dp) / 10 ** dp).toLocaleString("en-GB");

export const SCENARIOS: ScenarioDef[] = [
  {
    id: "sleep-7h",
    title: "Sleeping longer on most nights",
    theme: "sleep",
    parameter: { label: "Hours a night", unit: "h", options: [7, 7.5, 8], defaultValue: 7 },
    assumption: (v) => `Suppose you averaged ${fmt(v)} hours of sleep on most nights for several weeks.`,
    size: (twin, v) => {
      const s = twin.wearableSignals.find((w) => w.metric === "sleep_asleep");
      if (!s || s.avg7d === null) return null;
      const gap = v - s.avg7d;
      const base = `Your recorded average is ${fmt(s.avg7d)} h over ${s.days} nights${s.stale ? ` up to ${s.latestDay} (too old to describe the present)` : ""}.`;
      return gap > 0
        ? `${base} The assumption is about ${Math.round(gap * 60)} more minutes a night, around ${fmt(gap * 7)} h a week, if those nights were typical.`
        : `${base} That already meets the assumption, so this scenario wouldn't change your recorded sleep.`;
    },
    evidenceIds: ["mp-healthy-sleep-1", "nhlbi-sleep-1"],
    watch: ["Sleep from your wearable", "Resting heart rate", "Heart rate variability", "How your afternoon energy feels"],
    wearables: ["sleep_asleep", "resting_heart_rate", "hrv_sdnn"],
    biomarkers: [],
    uncertainty: ["Wearables estimate sleep; they can't measure it exactly.", "Sleep quality matters as well as duration, and Clarity only sees duration.", "Two weeks of data may not represent your usual sleep."],
  },
  {
    id: "walk-3x",
    title: "Brisk walks on weekdays",
    theme: "activity",
    parameter: { label: "20-minute walks a week", unit: "walks", options: [2, 3, 5], defaultValue: 3 },
    assumption: (v) => `Suppose you added a 20-minute brisk walk on ${v} weekdays, every week.`,
    size: (_twin, v) => `${v} × 20 minutes is ${v * 20} minutes of moderate activity a week. WHO guidance for adults is at least 150 minutes a week, and any activity counts towards it.`,
    evidenceIds: ["who-physical-activity-1", "who-physical-activity-2"],
    watch: ["Steps from your wearable", "Resting heart rate"],
    wearables: ["steps", "resting_heart_rate"],
    biomarkers: [],
    uncertainty: ["Clarity counts steps, not intensity, so it can't tell a brisk walk from a stroll.", "Your existing activity (for example gym sessions) may not appear in step counts."],
  },
  {
    id: "fibre-lunch",
    title: "Fibre-rich lunch swaps",
    theme: "cholesterol",
    parameter: { label: "Lunches a week", unit: "lunches", options: [1, 2, 3], defaultValue: 1 },
    assumption: (v) => `Suppose ${v} lunch${v === 1 ? "" : "es"} each week became a fibre-rich option, such as lentils, beans or wholegrains.`,
    size: (_twin, v) => `That's ${v} of 7 lunches a week (${Math.round((v / 7) * 100)}%). The rest of your eating stays as it is in this scenario.`,
    evidenceIds: ["who-healthy-diet-1", "nhs-lower-cholesterol-1"],
    watch: ["LDL and total cholesterol at your next blood test"],
    wearables: [],
    biomarkers: ["LDL", "CHOL_TOTAL"],
    uncertainty: ["Cholesterol depends on many things besides food, including genes, weight, activity and medicines.", "A single result can vary between tests; a change usually needs a repeat test to see."],
  },
];

export function exploreScenario(twin: DigitalHealthTwin, id: string, value?: number): ScenarioView | null {
  const def = SCENARIOS.find((s) => s.id === id);
  if (!def) return null;
  const v = value !== undefined && def.parameter.options.includes(value) ? value : def.parameter.defaultValue;

  const wear = twin.wearableSignals.filter((w) => def.wearables.includes(w.metric));
  const labs = twin.clinicalSignals.filter((c) => c.code && def.biomarkers.includes(c.code));
  const observed: ScenarioView["observed"] = [
    ...wear.map((w) => ({
      label: w.label,
      value: w.avg7d === null ? "no data" : `${w.avg7d.toLocaleString("en-GB")} ${w.unit} (${w.days}-day average)`,
      source: `${w.provenance === "synthetic_seed" ? "Synthetic demo data" : "Your wearable export"}, latest ${w.latestDay}`,
      stale: w.stale,
    })),
    ...labs.map((c) => ({
      label: c.name,
      value: `${c.valueText}${c.unit ? ` ${c.unit}` : ""} (lab range ${c.refText ?? "not printed"})`,
      source: `${c.ref.documentName ?? "Your records"}, ${c.observedOn ?? "undated"}`,
      stale: c.stale,
    })),
  ];
  for (const m of def.wearables) if (!wear.some((w) => w.metric === m)) observed.push({ label: m.replace(/_/g, " "), value: "not measured yet", source: "—", stale: false });
  for (const b of def.biomarkers) if (!labs.some((c) => c.code === b)) observed.push({ label: b, value: "not measured yet", source: "—", stale: false });

  const dataUsed = [
    ...wear.map((w) => `${w.days} days of ${w.label.toLowerCase()} up to ${w.latestDay} (${w.provenance === "synthetic_seed" ? "synthetic demo data" : "your export"})`),
    ...labs.map((c) => `${c.name} from ${c.ref.documentName ?? "your records"} (${c.observedOn ?? "undated"}), record ${c.ref.biomarkerId.slice(0, 8)}…`),
  ];

  const keys = new Set(def.wearables.map((w) => `wearable:${w}`));
  const observedAssociations = twin.relationships
    .filter((r) => r.kind === "observed_association" && (keys.has(`wearable:${r.from.id}`) || keys.has(`wearable:${r.to.id}`)))
    .map((r) => r.basis);

  return {
    id: def.id,
    title: def.title,
    theme: def.theme,
    parameter: def.parameter,
    value: v,
    assumption: def.assumption(v),
    observed,
    dataUsed: dataUsed.length ? dataUsed : ["None of your records relate to this scenario yet."],
    size: def.size(twin, v),
    observedAssociations,
    evidence: evidenceRefs(def.evidenceIds),
    watch: def.watch,
    uncertainty: def.uncertainty,
    causation: CAUSATION,
    notPredicted: NOT_PREDICTED,
  };
}

/** All values for every scenario, precomputed on the server so the client never calculates. */
export function allScenarioViews(twin: DigitalHealthTwin) {
  return SCENARIOS.map((s) => ({ id: s.id, title: s.title, parameter: s.parameter, views: s.parameter.options.map((o) => exploreScenario(twin, s.id, o)!) }));
}
