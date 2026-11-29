# Correlation methodology

**Version:** `correlation-0.1` (`src/server/preventive/correlations.ts`). Deterministic statistics on the person's own daily data. **Association only, never causation.**

## Pairs examined

| Pair | Alignment |
| --- | --- |
| Sleep → next-day resting heart rate | Night *d* with day *d + 1* |
| Sleep → next-day heart rate variability | Night *d* with day *d + 1* |
| Steps → sleep that night | Same day |
| Steps → resting heart rate | Same day |

The pairs are fixed in advance, not searched for, which limits false discoveries.

## Statistics

- **Data:** one value per day per metric (an import beats the seed). Only days where **both** values exist are used, so there's no interpolation.
- **Minimum:** **14 aligned days**, otherwise *Not enough data*.
- **Correlation:** **Spearman's ρ**, a rank correlation with ties given average ranks. It's robust to outliers and doesn't assume a straight-line relationship.
- **Significance:** a two-sided **permutation test**, 2,000 permutations with a fixed seed, so it's deterministic.
- **Multiple comparisons:** **Bonferroni** correction across the pairs that had enough data.
- **Reported as a pattern** only if the adjusted p < 0.05 **and** |ρ| ≥ 0.3. Strength: moderate (|ρ| ≥ 0.3) or strong (|ρ| ≥ 0.5). Everything else is *No clear pattern*, with ρ and p still shown.
- **Lab results** are never correlated: with two or three reports there aren't nearly enough paired observations.

## Language

- Sentences come only from fixed templates:
  - *"Over N days between A and B, X tended to come with higher/lower Y (Spearman ρ = …). This is a pattern in your own data during that period, not evidence that one causes the other."*
- A test scans every template for causal wording (`CAUSAL_PATTERN`: *causes, leads to, results in, due to, because of, drives, improves your…*).
- Published guidance on the topic is shown **separately** and labelled *not about your data*, so evidence and observation are never blended.

## Limitations

- Two weeks of data can show chance patterns, even after correction.
- Day-to-day factors such as illness, travel or alcohol aren't recorded and can drive both signals.
- Wearable sleep and HRV estimates vary by device.
