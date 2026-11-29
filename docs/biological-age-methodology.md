# Biological age: methodology research and status

**Version:** `biological-age-0.1-withheld` (`src/server/preventive/biological-age.ts`)
**Status:** experimental. Clarity checks **eligibility only** and **shows no number** in this version.

## Candidate method: Phenotypic Age

| | |
| --- | --- |
| Method | Phenotypic Age ("PhenoAge"): chronological age plus 9 routine blood markers, combined into a 10-year mortality score and then expressed in years |
| Developed in | Levine ME et al., *Aging* 2018;10(4):573-591, [doi:10.18632/aging.101414](https://doi.org/10.18632/aging.101414). Licence CC BY 3.0. Trained on NHANES III: 9,926 adults with complete biomarker data; outcome was ageing-related mortality over about 23 years of follow-up. |
| Validated in | Liu Z et al., *PLOS Medicine* 2018;15(12):e1002718, [doi:10.1371/journal.pmed.1002718](https://doi.org/10.1371/journal.pmed.1002718). Licence CC0. NHANES IV (1999–2010): 11,432 adults aged 20–84, after excluding people with missing biomarkers, without ≥ 8 h fasting, or without survey weights; 12.6 years of mortality follow-up. |
| Inputs | Albumin (g/L), creatinine (µmol/L), fasting glucose (mmol/L), CRP (log; mg/dL), lymphocyte %, mean cell volume (fL), RDW (%), alkaline phosphatase (U/L), white cell count (10³/µL), age (years) |
| Intended use | Research and population-level risk stratification. The authors note it shouldn't replace clinical biomarkers for medical decisions; Liu et al. list the lack of longitudinal data as the main limitation and call for evaluation in other cohorts. |

## Why Clarity withholds the number

Clarity read the published equations directly from both papers (Europe PMC full text for Levine 2018, Table 1; the equation images in Liu 2018), on 2026-11-29. They **disagree**:

| Item | Levine 2018, Table 1 | Liu 2018, equation |
| --- | --- | --- |
| Glucose coefficient | 0.1953 | 0.0195 |
| RDW coefficient | 0.3306 | 0.3356 |
| Alkaline phosphatase | 0.0019 (rounded) | 0.00188 |
| Intercept | not printed (in Supplement 1) | −19.907 |
| Mortality-score step (Gompertz, 120 months) | described; equation in Supplement 1 | not shown separately |
| Conversion to years | in Supplement 1 | 141.50 + ln(−0.00553 × ln(1 − xb)) / 0.09165 |

The definitive equation is in Levine 2018 *Supplement 1*, which couldn't be retrieved: PMC served a CAPTCHA page and the journal returned 403. The differences above aren't cosmetic. Glucose differs tenfold, and the conversion constants differ. So any number would depend on which version Clarity guessed. Under the product rules (*no fake biological age; only with a documented, verified method*), the module:

- checks every eligibility condition below;
- explains exactly what's missing or why the result isn't shown;
- **never shows an estimate.** The AI isn't allowed to produce one either.

## Eligibility rules (implemented and tested)

1. All 9 markers are present, with a numeric value and a unit Clarity can convert safely (hs-CRP or CRP accepted).
2. All 9 come from **one blood draw** (the same collection date).
3. CRP is above 0 (the method uses its logarithm).
4. Age is known, from birth year, so it can be out by up to a year, and is within the validated range of **20–84**.
5. A fasting sample is required by the method. Clarity can't verify this, so it's stated as a limitation.

## To enable a number later

1. Obtain Levine 2018 Supplement 1 (`aging-10-101414-s001.pdf`) and record the exact equation and constants here, with the source.
2. Implement it with a published worked example as a test vector, and add tests for each eligibility rule.
3. Show the result with its uncertainty and limitations, labelled experimental, and bump `BIO_AGE_METHOD_VERSION`.
