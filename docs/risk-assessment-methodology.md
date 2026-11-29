# Risk assessment methodology

**Registry version:** `risk-registry-0.1` (`src/server/risk/registry.ts`). Facts below were verified from the sources on 2026-11-29: Europe PMC records and full text where available, and qrisk.org.

## Rule

Clarity produces a risk estimate **only** when all three hold:

1. the person is eligible: they're in the tool's population and all inputs are available;
2. the tool's equations are verified from the primary source;
3. the tool's licence or terms permit use in Clarity.

Otherwise it shows **why there's no number**, the risk factors it can see (lab results against the lab's own range), and the inputs it doesn't collect. **In this version no tool meets conditions 2 and 3, so no risk percentage is produced.** The AI must never estimate risk.

## Tools reviewed

| Tool | Population | Outcome | Inputs | Status in Clarity |
| --- | --- | --- | --- | --- |
| **QRISK3**: Hippisley-Cox, Coupland, Brindle. *BMJ* 2017;357:j2099. [doi:10.1136/bmj.j2099](https://doi.org/10.1136/bmj.j2099) | Ages 25–84, England (QResearch practices); "developed for the UK population, and is intended for use in the UK" | 10-year CVD risk | Age, sex, ethnicity, deprivation (postcode), systolic BP and its variability, BMI, total:HDL cholesterol, smoking, family history of CHD < 60, diabetes type, treated hypertension, RA, AF, CKD 3–5, migraine, corticosteroids, SLE, atypical antipsychotics, severe mental illness, HIV/AIDS, erectile dysfunction | **Licence doesn't permit use.** qrisk.org forbids using the site to obtain scores as a web service or to develop or test software, and points to a licensed engine that is registered as a class 1 medical device. It also states the web calculator "is not intended for clinical use". |
| **SCORE2**: SCORE2 working group and ESC Cardiovascular risk collaboration. *Eur Heart J* 2021;42:2439-2454. [doi:10.1093/eurheartj/ehab309](https://doi.org/10.1093/eurheartj/ehab309) | Ages 40–69 in Europe, without previous CVD or diabetes; 4 risk regions | 10-year fatal and non-fatal CVD | Age, sex, smoking, systolic BP, total and HDL cholesterol (and region) | **Equations not verified**: the coefficients are in the full text and supplement, which couldn't be retrieved |
| **SCORE2-OP**: *Eur Heart J* 2021;42:2455-2467. [doi:10.1093/eurheartj/ehab312](https://doi.org/10.1093/eurheartj/ehab312) | Ages 70 and over, Europe; 4 regions | 5- and 10-year CVD events | Age, sex, smoking, diabetes, systolic BP, total and HDL cholesterol | **Equations not verified.** The abstract describes the model as supporting "shared decision-making between clinicians and patients". |
| **Pooled Cohort Equations** (2013 ACC/AHA guideline; Goff et al., *Circulation* 2014) | Not verified: the full text returned 403 | — | — | **Not in the registry**, because nothing beyond the citation could be verified |

## What Clarity can and can't supply

- **Has:** age (from birth year), sex at birth, total and HDL cholesterol from lab reports.
- **Never collects:** blood pressure, smoking, a diabetes diagnosis, blood-pressure treatment, previous CVD or statin use, ethnicity, BMI, postcode, family history, region, other conditions.
- A lab value is **never turned into a diagnosis**: a raised HbA1c isn't treated as "diabetes".

## What the person sees

- Professional guidance first: out-of-range results and *"a GP or practice nurse can calculate a validated risk score with you"*.
- Each tool: **Validated tool · Not calculated · status**, with its population, outcome, the reasons there's no number, the inputs (available, missing, or not collected by Clarity), the oversight statement and the citation.
- The lipid and blood-sugar results Clarity can see, each against the lab's own range.

## To enable a tool later

1. Obtain the verified equations, and a licence or terms that allow use (for QRISK3, the licensed engine).
2. Add the missing inputs with a clear, consented questionnaire. Blood pressure would need a measured value, not a guess.
3. Implement with published test vectors; set `methodStatus` to `verified_and_licensed`; keep the eligibility checks.
4. Show the result with its uncertainty, labelled as a validated tool, with professional guidance, and bump the registry version.
