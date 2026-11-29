# Digital twin architecture

**Version:** `digital-twin-0.1` (`src/server/twin/digital-twin.ts`), with scenarios `scenarios-0.2` (`src/server/twin/scenarios.ts`; M7.3 added adjustable assumptions, records used, the size of the change, uncertainty and a causation note).

The digital twin is **one structured, profile-scoped model of what Clarity holds about a person**. It's a map of their records, not a medical simulation.

## Principles

1. **It references canonical data and never copies it.** The twin is built on read from the existing snapshot (`loadSnapshot()`), the active plan and the timeline. Each clinical signal points at its canonical `biomarkerId` and `documentId`. There's no twin table and no second store.
2. **Provenance on everything:** source (extracted, corrected by you, synthetic seed, imported), timestamp, unit, confidence, freshness in days, and a stale flag (labs over a year old, wearables over 14 days).
3. **No invented links.** Every relationship has a `ground` and a human-readable `basis`, and a test checks that no relationship points at a node that doesn't exist (`danglingRelationships`).
4. **The 3D view reads the same model.** `/app/twin` passes `twin.organSystems` to the existing `BodyMap`, which falls back to 2D without WebGL, with 3D off or with reduced motion. All panels read `twin.*`; the component does no health calculation.

## Model

```
DigitalHealthTwin
  clinicalSignals   latest value per biomarker → ref { biomarkerId, documentId, documentName }, provenance, freshness, systems
  wearableSignals   7-day average per metric, days, latest day, freshness, imported vs synthetic
  organSystems      measured markers, missing core markers, number outside range, data state (never a score)
  symptoms, goals, routines            what the person told Clarity
  historicalEvents                     the unified timeline
  recommendations, completedActions    the current plan and action history
  relationships[]                      { from, to, kind, ground, basis }
```

## Where relationships come from

| Ground | Example | Source |
| --- | --- | --- |
| `definition` | LDL → cardiovascular (*measures*) | Reviewed biomarker definitions (primary or supporting role) |
| `record_link` | Ferritin → synthetic-blood-report.pdf | The record's own `documentId` |
| `curated_evidence` | Ferritin → energy theme | A curated evidence note on that theme that names the marker (e.g. *What ferritin measures*) |
| `clarity_mapping` | Symptom "Energy dips…" → energy theme; sleep → sleep theme | The documented `THEMES` table: keywords and the signals for each theme |
| `your_data` | Sleep ↔ next-day resting heart rate | An M5 correlation that met the significance threshold, labelled as association only |

The themes are **sleep**, **energy**, **activity** and **cholesterol**. A theme links to measured signals only when the mapping or the curated evidence supports it. Wearables aren't tied to an organ; they appear as *whole-body signals*.

## Scenario exploration (foundation)

Each scenario (*sleep ≥ 7 h*, *a 20-minute walk three times a week*, *a fibre-rich lunch swap*) shows four things, kept visibly separate:

1. **Your data**: the observed values, with source and freshness, or *not measured yet*.
2. **Assumption (hypothetical)**: always phrased "Suppose…".
3. **Published evidence**: general curated sources, *not about you*.
4. **Not predicted**: *"Clarity doesn't predict how your numbers would change."*

The module produces **no projected values**, and a test checks the text never says a number "would fall to" or "rise by" anything. Turning this into real scenario modelling is M7 work, and only with validated methods.
