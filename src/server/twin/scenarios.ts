import { evidenceRefs } from "../evidence/refs";
import type { DigitalHealthTwin } from "./digital-twin";

/**
 * Scenario exploration FOUNDATION (M6.4). Educational "what if" views that keep four things
 * visibly separate:
 *   1. observed  — what the person's own records show (with source and freshness)
 *   2. assumption — the hypothetical change, stated explicitly
 *   3. evidence  — what curated published sources say on the topic (general, not personal)
 *   4. not predicted — Clarity makes NO forecast of how any number would change
 * There is deliberately no projected value anywhere in this module.
 */

export const SCENARIO_VERSION = "scenarios-0.1";

export interface ScenarioView {
  id: string;
  title: string;
  theme: string;
  assumption: string;
  observed: { label: string; value: string; source: string; stale: boolean }[];
  observedAssociations: string[];
  evidence: ReturnType<typeof evidenceRefs>;
  watch: string[];
  notPredicted: string;
}

const NOT_PREDICTED =
  "Clarity doesn't predict how your numbers would change. Effects differ from person to person, and this isn't a forecast or a recommendation to change treatment.";

interface ScenarioDef {
  id: string;
  title: string;
  theme: string;
  assumption: string;
  evidenceIds: string[];
  watch: string[];
  wearables: string[];
  biomarkers: string[];
}

export const SCENARIOS: ScenarioDef[] = [
  {
    id: "sleep-7h",
    title: "Sleeping at least 7 hours on most nights",
    theme: "sleep",
    assumption: "Suppose you averaged 7 or more hours of sleep on most nights for several weeks.",
    evidenceIds: ["mp-healthy-sleep-1", "nhlbi-sleep-1"],
    watch: ["Sleep from your wearable", "Resting heart rate", "Heart rate variability", "How your afternoon energy feels"],
    wearables: ["sleep_asleep", "resting_heart_rate", "hrv_sdnn"],
    biomarkers: [],
  },
  {
    id: "walk-3x",
    title: "A 20-minute brisk walk on three weekdays",
    theme: "activity",
    assumption: "Suppose you added a 20-minute brisk walk on three weekdays, every week.",
    evidenceIds: ["who-physical-activity-1", "who-physical-activity-2"],
    watch: ["Steps from your wearable", "Resting heart rate"],
    wearables: ["steps", "resting_heart_rate"],
    biomarkers: [],
  },
  {
    id: "fibre-lunch",
    title: "Swapping one lunch a week for a fibre-rich option",
    theme: "cholesterol",
    assumption: "Suppose one lunch each week became a fibre-rich option, such as lentils, beans or wholegrains.",
    evidenceIds: ["who-healthy-diet-1", "nhs-lower-cholesterol-1"],
    watch: ["LDL and total cholesterol at your next blood test"],
    wearables: [],
    biomarkers: ["LDL", "CHOL_TOTAL"],
  },
];

export function exploreScenario(twin: DigitalHealthTwin, id: string): ScenarioView | null {
  const def = SCENARIOS.find((s) => s.id === id);
  if (!def) return null;
  const observed: ScenarioView["observed"] = [
    ...twin.wearableSignals
      .filter((w) => def.wearables.includes(w.metric))
      .map((w) => ({
        label: w.label,
        value: w.avg7d === null ? "no data" : `${w.avg7d.toLocaleString("en-GB")} ${w.unit} (${w.days}-day average)`,
        source: `${w.provenance === "synthetic_seed" ? "Synthetic demo data" : "Your wearable export"}, latest ${w.latestDay}`,
        stale: w.stale,
      })),
    ...twin.clinicalSignals
      .filter((c) => c.code && def.biomarkers.includes(c.code))
      .map((c) => ({
        label: c.name,
        value: `${c.valueText}${c.unit ? ` ${c.unit}` : ""} (lab range ${c.refText ?? "not printed"})`,
        source: `${c.ref.documentName ?? "Your records"}, ${c.observedOn ?? "undated"}`,
        stale: c.stale,
      })),
  ];
  for (const m of def.wearables) if (!twin.wearableSignals.some((w) => w.metric === m)) observed.push({ label: m.replace(/_/g, " "), value: "not measured yet", source: "—", stale: false });
  for (const b of def.biomarkers) if (!twin.clinicalSignals.some((c) => c.code === b)) observed.push({ label: b, value: "not measured yet", source: "—", stale: false });

  const keys = new Set(def.wearables.map((w) => `wearable:${w}`));
  const observedAssociations = twin.relationships
    .filter((r) => r.kind === "observed_association" && (keys.has(`wearable:${r.from.id}`) || keys.has(`wearable:${r.to.id}`)))
    .map((r) => r.basis);

  return { id: def.id, title: def.title, theme: def.theme, assumption: def.assumption, observed, observedAssociations, evidence: evidenceRefs(def.evidenceIds), watch: def.watch, notPredicted: NOT_PREDICTED };
}
