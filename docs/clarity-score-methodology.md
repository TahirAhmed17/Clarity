# Clarity Score methodology

**Version:** `clarity-score-0.1-experimental` (constant `METHODOLOGY_VERSION` in `src/server/score/clarity-score.ts`)
**Status:** experimental. Clarity chose these areas, weights and point rules. They have **not** been clinically reviewed or validated. The app always shows: *"Experimental overall health overview — not a diagnosis."*

## What it is and isn't

- It's a 0–100 summary of how the health information Clarity holds compares with simple, stated rules. It's meant to help people see the overall picture and how it changes.
- It is **not** a clinical risk score, a diagnosis, or a measure of "optimal" health. *Within the lab's range* means within the range the lab printed, nothing more.
- It is calculated **deterministically** by code. The AI never calculates it or changes it; it can only explain the calculation output.

## Three layers, kept separate

1. **Measurements**: biomarkers (as extracted, or as corrected by the user), daily wearable aggregates, and plan-step outcomes. They're read from the existing snapshot (`loadSnapshot()`) and never changed.
2. **Domain calculations**: one rule per area (below), each with a minimum amount of data.
3. **Composite**: a weighted average over the areas that could be calculated.

## Inventory of inputs (what this version uses)

| Input | Unit and provenance | Used for |
| --- | --- | --- |
| Lab results with a numeric value and a printed range | As reported by the lab (or corrected by the user); range from **the same report** | The three lab areas |
| Sleep (asleep minutes per night) | Apple Health export or synthetic seed; one value per day (user import beats seed) | Sleep and recovery |
| HRV (SDNN), resting heart rate | Same | **Shown, not scored**: individual, with no universal target |
| Steps | Same | **Shown, not scored**: activity guidance is given in active minutes, and Clarity has no verified step target suited to the person |
| Plan steps marked done or skipped | `action_history` | Plan follow-through |

**Not used:** symptoms and goals (not measurements), active energy, heart rate, unrecognised biomarkers, values reported as a bound (for example `>90`), and results without a usable range or collection date.

## Areas and rules

The lab areas split supported biomarkers by their **primary** body system (from `src/server/biomarkers/definitions.ts`), so no result counts twice.

| Area | Weight | Rule | Minimum data |
| --- | --- | --- | --- |
| Metabolic and heart markers | 25 | Primary system metabolic or cardiovascular. Each result gets **1** within the lab's range, **½** just outside it (by ≤ 10% of the limit), **0** further out; the average × 100. | 2 results |
| Organ system markers | 25 | Same rule; primary system liver, kidneys, thyroid or blood | 2 results |
| Other lab markers | 15 | Same rule; supported results with no primary system (for example vitamin D, ferritin, CRP) | 2 results |
| Sleep and recovery | 20 | Average of the last 7 recorded nights: **100 at ≥ 7 h**, minus 25 points per hour below, with a floor of 0. The 7-hour figure comes from the adult guidance in the evidence catalogue (MedlinePlus *Healthy Sleep*, NHLBI *How Much Sleep Is Enough*). The 25-points-per-hour slope is Clarity's own choice. | 5 nights |
| Physical activity | 0 | Shown for context, never scored in this version | — |
| Plan follow-through | 15 | Of the plan steps marked done or skipped in the last 14 days, the share marked done × 100. Unmarked steps don't count. | 3 outcomes |

Why the ½ band: it stops a result just over the line counting the same as one far outside it. That doesn't mean a value just outside the range is safe: every out-of-range result is still listed separately (see *Flagged results*).

## Missing, stale and invalid data

- An area without its minimum data is **"Not enough data"**. It is left out of the composite, never counted as 0, 100 or an average.
- **Stale data:** lab results older than **365 days**, and sleep data whose latest night is more than **14 days** old, are shown but not scored.
- **Left out and listed:** values that look implausible for their unit (the plausibility limits in the biomarker definitions), undated results, results without a usable range, values reported as a bound, and unrecognised biomarkers.
- **Composite:** Σ(weight × area score) / Σ(weight of the scored areas). Re-scaling the weights to the areas used is stated in the app, under *Why this score?*.
- **Insufficient data:** there is no number unless **at least one lab area is scored** and the scored areas cover **≥ 50%** of the total weight (95). Otherwise the app shows *"Not enough information for a score yet"*.
- **Confidence:** *high* when at least 80% of the weight is covered, *moderate* when at least 50%, *low* otherwise (no score).

## Flagged results

Every latest result outside its lab's printed range is returned in `flagged`, whatever the score. Each one comes with its value, unit, range, previous value (in the same unit), date and source. Home shows them in a *Worth checking* panel beside the score, with the same visual weight, so a good score can't hide them.

## Seven-day trend

There is **no stored score history**, so no new database table was needed. The trend is **recalculated on read** for each of the last 7 days, with the current methodology and only records dated on or before that day. The app says exactly that, and that these aren't scores recorded at the time. With fewer than 2 days that have a score, it shows *"Not enough history yet"*. When nothing new was dated in the 7 days, the line is flat, and the app says why.

## Active days

This is the number of days in the last 7 with at least one plan step marked done. It isn't a streak, so a rest day never resets anything. It's shown on the score card but doesn't change the score.

## Determinism and versioning

- `calculateClarityScore(input, asOf)` is pure: the same input and date always give the same result.
- `sourceSnapshotId` is a stable hash of the inputs and the methodology version.
- Any change to an area, weight, rule or threshold must bump `METHODOLOGY_VERSION` and update this document and `tests/clarity-score.test.ts`.

## Known limitations

- The ranges are each lab's own, and labs differ. Being within range isn't the same as optimal.
- Every result in an area carries equal weight. Some results matter more clinically, and this version doesn't attempt to rank them.
- Sleep duration alone isn't sleep quality. HRV and resting heart rate would need a personal baseline before they could be scored.
- Recalculated history uses the dates on the records, not when they were uploaded.
