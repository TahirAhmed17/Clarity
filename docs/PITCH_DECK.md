# Clarity: pitch deck draft (PowerPoint-ready)

Twelve slides. The seven-slide demo outline maps onto slides 1, 3, 4, 5, 6, 7 and 12. Slides 2 and 8–11 add the wedge, technical walkthrough, comparison, market and business case. Product claims below are limited to what was implemented **and tested** on 2026-12-01 (see `docs/DEMO_SPRINT.md`). Business numbers marked **Hypothesis** are untested assumptions. There is no traction, revenue or partnership to report.

---

### 1. People get numbers, not next steps *(outline 1: Problem)*
- A blood report is a page of values and ranges. Most people can't tell what matters or what to do tomorrow.
- Lab portals show results; wellness apps track habits. Few connect the two, and almost none say when it's a doctor's decision.
- Result: anxiety, guesswork, and "I'll deal with it later".

**Visual:** a cropped synthetic lab report (fixture A) beside a blank "So what do I do?" card.

### 2. Who Clarity is for, first
- **Initial wedge: 18–35-year-olds in Indian cities** who get a routine blood test (job, insurance, campus or gym checkups) and have a phone full of health data.
- They don't want a dashboard; they want a few concrete steps that fit their week.
- Why this group first: reachable through campuses and clubs, comfortable with apps, and underserved by tools aimed at 35–60 condition management. **Hypothesis**, to test in the pilot.

**Visual:** persona card (synthetic): "Sam, 34, first cholesterol flag, no idea what 'Desirable' means".

### 3. Upload once, with your context *(outline 2: upload, parsing, personal context)*
- Upload the digital PDF from your lab, plus an Apple Health export if you have one.
- Every value is read **deterministically**, with the lab's own units and ranges, including labels like "< 3.0 Optimal".
- Age, height and weight are picked up from the report header when printed, then **confirmed by the user**. Missing details are asked for, never invented.

**Visual:** screenshot 2 + 3 (report card, "Let's confirm a few details").

### 4. Personal, within honest limits *(outline 3: age, height, weight, BMI)*
- BMI is calculated only from confirmed age, height and weight, and always labelled "calculated".
- Adult categories (CDC) apply only from age 20. For 2–19, Clarity shows the number and says age-appropriate interpretation isn't available. No invented percentiles.
- A missing value says exactly what to add; the rest of the app keeps working.

**Visual:** screenshot 4, plus fixture B's teen note as an inset.

### 5. Today's 3 *(outline 4: data-linked actions)*
- Home shows **up to three** steps for today: one, two or three, never padded.
- Each step has a practical action, a reason tied to the user's data, and a "Based on" list (lab value, range, date, file; BMI; wearable average).
- **Safety first:** a result outside the lab's range puts "book a GP" at the top; lifestyle tips can't outrank it. Patterns are described as associations, not causes.

**Visual:** screenshot 5 (step 1 expanded).

### 6. All the detail, in one place *(outline 5: Results)*
- Results holds every biomarker with the lab's range, what needs attention, changes over time, source and date.
- Calculated values (BMI) are marked apart from extracted ones.
- Home no longer repeats the same flags beside the score: **Home = what to do, Results = what the data says, Plan = what you follow through.**

**Visual:** screenshot 6 + 7.

### 7. Knowing when it's the doctor's call *(outline 6: doctor handoff)*
- Medication, dose and treatment questions never reach the AI. Clarity explains it can't change treatment and offers **"Prepare a question for my doctor"**.
- That opens a one-page summary: the question, flagged results with lab ranges and dates, measurements and plan. The user reviews it; nothing is sent automatically.

**Visual:** screenshot 8 → 9.

### 8. How it works (technical walkthrough)
- **Parsing:** pdf.js text layer → row parser → lab-printed ranges. Ambiguous dates, units and labels are flagged, not guessed. No AI touches the numbers.
- **Provenance:** every value carries its source (extracted / typed / calculated), file and date. Corrections keep the original.
- **Today's 3:** a deterministic engine ranks curated actions by triggers (out-of-range results, BMI, wearable averages, goals, symptoms) with evidence IDs. The AI (Gemini, with an offline mock fallback) only explains; a safety layer strips doses and diagnoses.
- **Handoff:** fixed medication rule → doctor summary page. Built on Next.js, Postgres/Supabase (RLS), tested with Vitest and Playwright on synthetic data.

**Visual:** a 5-box flow: PDF → parser → records with provenance → engine → Today's 3 / doctor summary.

### 9. Where Clarity sits
| | Lab portals (e.g. lab apps) | Wellness coaches (e.g. Lemon Health) | Clarity |
| --- | --- | --- | --- |
| Starts from | Your report | Your goals, habits and labs | Your report and context |
| Gives you | Values and ranges | A daily plan with a "why", coaching chat, health score | Up to 3 steps linked to the exact result, plus the evidence |
| Doctor boundary | Not their focus | "Not medical advice" | Fixed medication rule + one-page summary for the appointment |
| Audience | Everyone tested | Adults managing blood sugar, BP, cholesterol, weight | 18–35, first signals (wedge) |

Lemon Health already ships daily actions with explanations, nutrition, sleep and chat. Clarity's difference is narrower: report-first evidence, an explicit doctor handoff, and a younger first audience. **We don't claim to be broader.**

**Visual:** this table, Clarity column highlighted.

### 10. Market size (with assumptions)
- **Context (sourced):** India's diagnostic testing market is estimated at about **USD 12.4 billion in 2025** ([IMARC](https://www.imarcgroup.com/india-diagnostic-testing-market)); estimates for diagnostic labs and services cluster around USD 11–12 billion ([Ken Research](https://www.kenresearch.com/industry-reports/india-diagnostic-laboratories-market.md)). India has about **371 million people aged 15–29** ([UN India](https://india.un.org/en/node/301008)).
- **TAM (hypothesis):** Indians who receive at least one blood report a year × annual value of interpretation and follow-through. *Inputs to source:* tested population (insurer, lab or NFHS data) and price.
- **SAM (hypothesis):** urban 18–35s with a smartphone and a digital lab report.
- **SOM (hypothesis):** what one city's campuses and clubs can reach in year 1, for example 0.1–0.5% of SAM, depending on pilot conversion.
- We state formulas, not invented totals; each input gets a source before the numbers are filled in.

**Visual:** three nested circles with formulas, each labelled "hypothesis".

### 11. Go-to-market and who pays
- **First users:** students and early-career professionals via campus health weeks, running/fitness clubs and Tafasa community sessions (**hypothesis**).
- **Pilot:** onboard 50–100 people in person (demo first on synthetic data) → those who consent upload their own report; measure upload completion, steps marked done at 14 days, and doctor-summary use.
- **Who could pay (hypotheses to test):** individuals (a low monthly fee for follow-through and report history), employers or colleges (wellness benefit), labs (a post-report companion for their customers).
- **Willingness to pay:** fake-door pricing page in the pilot, Van Westendorp survey, and a paid "report review pack" offer. No pricing is validated yet.

**Visual:** funnel (reach → upload → confirm details → act → return) with "to be measured".

### 12. What the demo proves, and what's next *(outline 7: results, limitations, next steps)*
- **Proven in the demo (synthetic data, automated tests):** report → confirmed personal details → correct, age-appropriate BMI → up to three evidence-linked steps with safety first → one Results page → medication questions routed to a doctor summary. 156 unit tests, 33 browser tests, 11 real-auth tests pass.
- **Not yet validated:** real-world report layouts beyond the tested formats, scanned reports (OCR), whether users act on the steps, willingness to pay, clinical review of the step library.
- **Roadmap (priority order):** (1) pilot with consenting users; (2) clinician review of actions and wording; (3) WhatsApp agent for the daily steps; (4) more lab layouts + OCR; (5) height and weight from Apple Health; (6) BMI-for-age percentiles from CDC tables; (7) mobile app.

**Visual:** checklist (green = proven, grey = to validate) and a short roadmap ribbon.
