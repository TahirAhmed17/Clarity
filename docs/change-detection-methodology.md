# Change detection methodology

**Version:** `change-detection-0.1` (`src/server/preventive/changes.ts`). Deterministic and unit-safe. It describes **how much** something moved and the yardstick used, never whether that's good or bad.

## Lab results (latest result vs the one before)

| Classification | Rule |
| --- | --- |
| Moved across the lab's range | Within the lab's printed range at one result and outside it at the other |
| Notable change | Moved at least **25% of the lab's range width** (two-sided range), or at least **20% of the limit** (one-sided range such as `< 3.0`) |
| Small change | Less than that. Shown as *"lab and day-to-day variation alone can move a result this much"* |
| Can't compare | Different units (even if convertible), or no printed range in the same unit to judge against |
| Measured once | Only one result |

- **Units:** changes are compared only like with like (`biomarkerHistories`), and never judged across different units.
- **Stale:** a latest result older than **365 days** is marked *older than a year* and kept out of the top insights.
- **Why a share of the range:** the ideal yardstick is a *reference change value* built from each analyte's analytical and within-person biological variation. Clarity doesn't yet hold verified biological-variation data, so it uses the lab's own range width as a stated, conservative proxy. That's a limitation, written next to every result (*How it's judged*).

## Wearables (last 7 days vs the 7 before)

- One value per day per metric: an import beats the synthetic seed, and the larger sample count wins.
- At least **5 days in each week**, otherwise *Not enough data*.
- **Notable** only if the difference in weekly averages is larger than **one standard deviation of the earlier week**, the person's own day-to-day spread. Otherwise *within your usual range*.
- Latest data more than **14 days** old is marked *Data too old* and not described as a current change.

## Things the person told Clarity

Symptoms (with start dates) and goal or routine changes are listed with their dates and the provenance *You told us*. They're never classified or interpreted.
