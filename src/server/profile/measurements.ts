import type { Measurement, PersonalMeasurements } from "@/lib/domain";

export type MeasureKey = keyof PersonalMeasurements;
export const MEASURE_KEYS: MeasureKey[] = ["ageYears", "heightCm", "weightKg"];
export const MEASURE_LABEL: Record<MeasureKey, string> = { ageYears: "Age", heightCm: "Height", weightKg: "Weight" };

/**
 * Merges confirmed values into what's stored. A value read from an OLDER report never silently
 * replaces a value that applies to a later date; it's reported back in `kept` instead.
 * A value the person types themselves always wins (they're correcting it now).
 */
export function mergeMeasurements(existing: PersonalMeasurements, incoming: PersonalMeasurements): { merged: PersonalMeasurements; kept: MeasureKey[] } {
  const merged: PersonalMeasurements = { ...existing };
  const kept: MeasureKey[] = [];
  for (const key of MEASURE_KEYS) {
    const next = incoming[key];
    if (!next) continue;
    const cur = existing[key];
    const olderReport = next.source === "report" && cur?.recordedOn && next.recordedOn && next.recordedOn < cur.recordedOn;
    if (olderReport && cur.value !== next.value) {
      kept.push(key);
      continue;
    }
    merged[key] = next as Measurement;
  }
  return { merged, kept };
}
