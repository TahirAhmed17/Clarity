# Demo sprint: upload → personal context → Today's 3 → Results → doctor handoff

Branch `feature/demo-todays-3`, cut from `9fe0195` (the favourable-label parser fix). Uncommitted, pending the owner's go-ahead. Synthetic data only (`DATA_MODE=seed` for the demo; isolated PGlite and the `clarity-e2e` stack for tests).

## What changed

| Area | Change | Key files |
| --- | --- | --- |
| Personal details | The report reader picks up **age, height and weight** from the report header, but only when label, number and unit are printed together. Unclear values ("Age: 34 M", or a height with no unit) are flagged for confirmation, never guessed. A review card appears right after upload ("Let's confirm a few details before personalising your results."): values are prefilled with the printed text, only missing ones are asked for, and everything is editable. An older report never silently replaces a newer saved value. Stored with provenance (report or typed, document, date) in `profiles.preferences.measurements`. No migration. | `server/ingestion/pdf/personal-details.ts`, `components/features/personal-details.tsx`, `app/api/profile/measurements/route.ts`, `server/profile/measurements.ts` |
| BMI | kg / m², only with valid age, height and weight. Adult CDC categories from age 20 only. Ages 2–19 get the number plus "BMI calculated. Age-appropriate interpretation is not available in this demo." Under 2: no BMI, growth assessment note. Missing or invalid input says exactly what to add. Always labelled "calculated". | `lib/bmi.ts` |
| Today's 3 (Home) | Up to three actions from the existing deterministic engine, never padded. Each has a step, a data-linked "why" and a **Based on** list (lab value + lab range + date + file, BMI, wearable average, goal). A result outside the lab's range keeps the "book a GP" step first. Its CTA opens the doctor summary. Empty state when nothing is supported. Adult BMI is a new engine input (walk step). | `server/today/todays-three.ts`, `components/features/todays-three.tsx`, `server/recommendations/engine.ts` |
| Less repetition | Home no longer repeats the flagged-results panel beside the score (flags live in Results and in the safety step). The score stays on Home, below Today's 3. | `components/features/clarity-score-card.tsx`, `app/app/page.tsx` |
| Results | "Insights" renamed **Results** (nav and page). It opens with **About you** (age, height, weight with source and date, BMI marked calculated, CDC links) and links to Body view, Changes over time and the Doctor-ready summary. | `app/app/insights/page.tsx`, `components/features/about-you.tsx` |
| Doctor handoff | Medication, dose and treatment questions **never reach the AI engine**. They get a fixed answer ("Clarity can't recommend starting, stopping, combining or changing the dose…") and the CTA **"Prepare a question for my doctor"**, which opens the existing one-page summary with the question at the top. Nothing is sent anywhere. The summary also shows measurements and BMI. | `server/ai/medication-handoff.ts`, `server/ai/service.ts`, `components/features/companion-response.tsx`, `app/app/doctor-summary/page.tsx` |
| Fixtures | Three synthetic PDFs in `samples/demo/` (adult complete, 15-year-old, missing weight) with source notes. | `scripts/generate-demo-fixtures.ts`, `samples/demo/README.md` |

## Verified (2026-12-01)

| Check | Result |
| --- | --- |
| `npm run check` (typecheck, lint, vitest) | **156/156** (13 new in `tests/demo-sprint.test.ts`) |
| `npm run build` | clean |
| `npx playwright test` (seed) | **33/33**: 29 existing (2 files updated for the intended Home and Results changes) + 4 new in `e2e/demo-journey.spec.ts` |
| `npm run test:e2e:auth` (isolated Supabase) | **11/11** (Phase 1 unaffected) |

The browser walkthrough (`e2e/demo-journey.spec.ts`) covers:
- **Fixture A:** reset → upload → age, height and weight prefilled from the report → confirm → "BMI 27.2 · Overweight (adult range)" → Apple Health import → Home shows ≤3 steps, safety step first, every "Based on" list populated (LDL with lab range and source file, BMI calculated), no repeated flags panel → Results shows About you with source and date, "< 3.0 Optimal" range → doctor summary shows BMI and LDL.
- **Medication question:** "Should I increase my dose?" → fixed answer + "Prepare a question for my doctor" → the summary shows the question.
- **Fixture B:** BMI 19.5 with the age-appropriate-interpretation note; no adult category or percentile.
- **Fixture C:** weight shown as missing, BMI "not calculated … add your weight", Home and Results still work.

The main local database was never touched. No real health records were used.

## Deferred

- Separate **Health Agent** and **Recommendations** destinations, and the curated product showcase (optional in the brief; not started).
- WhatsApp agent, mobile app, Zepp.
- Age- and sex-specific BMI-for-age percentiles (needs the CDC growth-chart LMS tables; not implemented, so not shown).
- Reading height and weight from Apple Health (`HKQuantityTypeIdentifierBodyMass` is still skipped by the existing parser).
- Wider de-duplication: Preventive still has its own "next move" and change list.

## Screenshot checklist (in presentation order, synthetic demo at http://localhost:3200)

1. Home before upload: greeting, **Today's 3** for the demo profile.
2. Home → *Add blood report* → `samples/demo/synthetic-fixture-a-adult.pdf`: the report summary card.
3. The **Let's confirm a few details** card with "From your report: 'Weight: 74 kg'".
4. After **Confirm details**: "BMI 27.2 · Overweight (adult range) · calculated…".
5. Home **Today's 3** with the first step's **Based on** opened (LDL, lab range, date, file).
6. **Results** → About you (source and date, "Calculated, not read from a report").
7. Results: a biomarker card showing a favourable-label range (`< 3.0 Optimal`).
8. Ask *"Should I increase my dose?"*: the answer with **Prepare a question for my doctor**.
9. Doctor-ready summary with **My question for the doctor** and the measurements line.
10. (Optional) Fixture B result card: BMI number + "Age-appropriate interpretation is not available in this demo."
11. (Optional) Fixture C: "Missing. Needed with height for BMI."

Before each run: Profile → **Reset demo** (or `POST /api/demo/reset {"confirm":"RESET"}`).

## Demo script (≈6 minutes)

| Time | Screen / route | Action | What to notice | Say |
| --- | --- | --- | --- | --- |
| 0:00 | `/` landing | Scroll once | Calm, one promise | "Lab reports give you numbers. Clarity gives you what to do next, and knows when it's a doctor's call." |
| 0:40 | `/app` | Point at Today's 3 | Three steps, each with a why | "Home is only about next steps. Every step says why and what data it came from." |
| 1:20 | `/app` | *Add blood report* → fixture A | Report read with the lab's own ranges | "Parsing is deterministic: no AI reads the numbers. We keep the lab's printed ranges, even labels like 'Desirable'." |
| 2:00 | Review card | Show prefilled values → **Confirm details** | Provenance under each field; BMI appears | "Age, height and weight come from the report, but the user confirms them. BMI is calculated, labelled as a screening measure, and adult ranges only apply from 20." |
| 2:50 | `/app` | Open **Based on** on step 1 | LDL value, lab range, date, file | "The top step is safety: a result outside the lab's range means 'see your GP', and lifestyle tips can't outrank it." |
| 3:40 | `/app/insights` (Results) | Scroll About you → a card | All detail in one place | "Results holds the evidence. We stopped repeating the same numbers on every page." |
| 4:30 | `/app` | Ask "Should I increase my dose?" | Fixed answer + CTA | "Medication questions never reach the AI. Clarity can't change treatment, so it helps you ask your doctor." |
| 5:10 | `/app/doctor-summary?question=…` | Show the question + Print | One page, nothing sent | "One page for the appointment, reviewed by the user, never shared automatically." |
| 5:40 | (slide) | | | "What the demo proves, what we still need to validate." |
