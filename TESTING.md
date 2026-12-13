# Testing

## How to run

```bash
npm run check        # tsc --noEmit + eslint + vitest
npm run db:verify    # migrations + seed on in-process Postgres (PGlite)
npm run build        # production build
npm run test:e2e     # build + Playwright walkthrough (or `npm run e2e` against an existing build)
```

Real-auth end-to-end tests (Phase 1) run against an **isolated** local Supabase stack, never the developer database:

```bash
npm run e2e:auth:stack          # starts project "clarity-e2e" (ports 584xx) in .e2e-supabase/, applies migrations, seeds synthetic data
npm run test:e2e:auth           # build + Playwright (playwright.auth.config.ts, app on :3400)
npm run e2e:auth:stack -- stop  # stop it
```

Confirmation and password-reset emails are read from the stack's own mail catcher. The script never runs `db reset`, and it applies migrations only to the test database URL after checking its port.

The Playwright walkthrough (`e2e/walkthrough.spec.ts`) follows `docs/DEMO_SCRIPT.md` on a production server it starts itself on port 3300, in seed mode with the mock AI engine and test-only reviewer credentials. CI runs it on every push and pull request (`.github/workflows/ci.yml`).

Tests live in `tests/`. Database tests use **PGlite**, a real Postgres build running in-process. The same `supabase/migrations/` files that Supabase gets are applied there, so no credentials are needed.

Additional M2 commands:

```bash
npx supabase db start   # local Supabase Postgres 17 (ports 553xx), applies supabase/migrations
npm run db:migrate      # supabase db push to DATABASE_URL
npm run db:seed
npm run bench:retrieval # needs local Supabase + Qdrant on :6333
npm run eval:engines    # engine evaluation; engines without keys are reported as skipped
```

## Recorded results — Telegram, voice, photos and languages (2026-12-13, Windows 11, Node 22.17, synthetic data only)

| Check | Result |
| --- | --- |
| `npm run check` | Pass: 238 tests in 19 files |
| Production build and `npx playwright test` | Pass: 40/40 (seed mode, mock AI) |
| Live rehearsal, real Gemini, **fake** Telegram server | Pass: text, voice note, photo review and save, PDF report, doctor PDF, linked phone updating the screen, Hindi question, Hindi emergency |
| Website voice, real Gemini, recorded test audio as the microphone | Pass: question heard and answered |

**Not tested:** voice notes and report photos on the real Telegram service (the bot connects and replied on a real phone on 14 December), a real phone photo, a real microphone, the real MedGemma 2 model, and the account tests in `e2e-auth` (last run 1 December).

**Found and fixed while testing:**
- Supplement-amount questions without the word "dose" reached the AI. So did possible emergencies.
- Questions in Hindi, Tamil or Hinglish skipped the English safety rules.
- A Hindi translation turned "isn't a diagnosis" into "isn't a disease", and "low vitamin D" into a deficiency. There's now a medical glossary, and a check that rejects that wording.
- The free Gemini limit of 15 requests a minute per model was reached. Clarity now switches models.

## Recorded results — Phase 1 accounts (2026-12-01, Windows 11, Node 22.17, synthetic data and throwaway test accounts only)

| Suite | Result |
| --- | --- |
| `npm run check` (typecheck, lint, vitest) | 139/139 (10 new in `tests/auth.phase1.test.ts`) |
| `npm run db:verify` | pass (migrations, including `auth_hardening`, plus seed twice on PGlite) |
| `npm run build` | clean; auth GET handlers are dynamic (ƒ) |
| `npm run test:e2e` (seed demo regression) | 29/29 |
| `npm run test:e2e:auth` (real Supabase Auth, isolated stack) | 11/11 |

**Unit and PGlite (`tests/auth.phase1.test.ts`):** the auth-mode matrix; `safeNext` open-redirect cases; identity resolution (demo, shared, misconfigured, signed out, user on seed data → 503); idempotent and concurrent profile creation; onboarding persisted next to food preferences; cross-user RLS on 11 tables (read, update, delete and insert all refused, rows unchanged); hardening (role, `auth_user_id` and `is_synthetic` updates refused, profile inserts refused, own name editable, self-approved suggestions refused); anonymous sees nothing. A mutation check confirmed the test fails without the `revoke`.

**Real-auth e2e (`e2e-auth/auth.spec.ts`):**
1. Signed-out visitors are redirected from `/app`, `/app/profile` and `/onboarding`; member APIs return 401; `/api/health` stays public.
2. Sign-up → confirmation email → link → onboarding (name, birth year, sex at birth, a goal, sleep) → Home greets the user by name. The session survives a reload, onboarding isn't repeated, the export shows the saved answers, and the account starts with no documents or results.
3. Sign-out ends the session (pages redirect, APIs 401).
4. Returning user: a wrong password gets the generic message; the right one goes straight to Home; signed-in users are sent away from `/sign-in`.
5. `next=https://evil.example/…` is ignored; `next=/app/profile` is honoured.
6. Skip onboarding → Home, not sent back after a reload; Profile offers "Finish setting up".
7. Cross-user: a second user can't see the first user's data, and gets 404 deleting or correcting the demo profile's records (database rows unchanged). Demo reset is 403.
8. Forgot password → email → reset page → new password; the old one stops working.
9. Forgot password for an unknown email gets the same answer.
10. Bad, reused or cancelled links (`/auth/callback` with a bad code, no code or an OAuth error; `/auth/confirm` with a bad token; `/reset-password` without a session) end on sign-in with a friendly message.
11. Google: the button links to `/api/auth/google`, which returns 303 to Supabase's `/auth/v1/authorize` with `provider=google`, the right `redirect_to` and an S256 PKCE challenge, and sets an HTTP-only code-verifier cookie. **Not followed to Google.** A full Google sign-in needs real credentials and is not verified.

**Bugs found by these tests and fixed:**
- The onboarding save was rejected whenever only some routine fields were filled: Zod 4's `z.record(z.enum(…))` requires every key. Fixed with `z.partialRecord`.
- `/app` logged a "Date.now() while prerendering" error for signed-in users (supabase-js reads the clock in `getUser()`). Identity resolution now calls `connection()` first.
- Demo reset returned 400 instead of 403 in accounts mode (the body was checked before the mode).

**Not verified:** Google sign-in end-to-end; email delivery through a real SMTP provider; the production Supabase project's dashboard settings; behaviour on Vercel.

## Recorded results — local review (2026-11-29, production build on localhost, seed mode)

**Hosting:** `npm run demo` runs a production server at http://localhost:3200, with synthetic data only, and pre-renders all 14 pages. The local Clarity database (Docker, port 55322) has every migration, including `meal_logs` (checked read-only: version list only), so `npm run demo -- --database` would also work. I didn't browse database mode, because that database holds the owner's real report.

**Automated sweep before the changes:** 16 routes × (1280 px, 390 px): all 200, no console errors, no horizontal overflow, no controls without an accessible name, no images without alt text. The problems found were structural (see IMPLEMENTATION_PLAN.md, *Local review*).

| Check after the changes | Result |
| --- | --- |
| `npm run check` | ✅ **129 / 129** (+3: seed date anchoring and pinning; corrections and meals on the timeline) |
| Playwright, all specs | ✅ **29 / 29** (+3 navigation: grouped sidebar, mobile More sheet with Escape and navigation, old URLs redirect; M6 and M7 specs updated to the merged pages) |
| Demo with current synthetic data | Clarity Score now includes sleep (4 of 5 areas, 85%); wearable changes describe the current week; patterns use 27–28 aligned days, and one labelled association appears (steps ↔ sleep that night) |

Screenshots: `artifacts/local-review/`.

## Recorded results — M7 (2026-11-29, Windows 11, Node 22.17, synthetic data only)

**Baseline before M7** (branch `feature/m6-digital-twin-food`): 119/119 Vitest and 23/23 Playwright locally; PR #9's CI on GitHub was green.

| Check | Result |
| --- | --- |
| `npm run check` | ✅ **126 / 126** (+7 in `tests/m7.test.ts`; the M6 scenario tests still pass against `scenarios-0.2`) |
| `next build` | ✅ (`/app/risk`) |
| Playwright, all specs | ✅ **26 / 26** (3 M7 + 4 M6 + 4 M5 + 5 M4 + 10 walkthrough), 2 consecutive full runs green |

**Unit coverage:**
- **Registry:**
  - every tool has a DOI, population, inputs, oversight and a method status;
  - the synthetic 30-year-old is outside SCORE2 (40–69) but within QRISK3 (25–84), and is still not calculated: inputs not collected, and the licence doesn't permit use;
  - an unknown birth year and missing labs are reported, never assumed;
  - factors are listed against the lab's range;
  - **no risk percentage in the output**; `estimate` is always null.
- **Organ age:** not available; the candidate needs about 4,979 plasma proteins.
- **Scenarios:**
  - every option of every scenario has a "Suppose…" assumption containing the chosen value, the records used, uncertainty, a causation note and *not predicted*;
  - no outcome-projection wording;
  - size arithmetic: sleep 54 more minutes a night with the stale data flagged; walks 100 vs 150 minutes; lunches 2 of 7 (29%);
  - the records used cite the source file and record id;
  - an unoffered value falls back to the default.

**Browser coverage** (`e2e/m7.spec.ts`):
- **Risk and research:**
  - professional guidance comes first;
  - three tool cards marked *Validated tool · Not calculated*, with QRISK3's licence status and the SCORE2 age reason;
  - no percentage anywhere;
  - risk factors and not-collected inputs;
  - organ age shown as not available;
  - biological age history: none;
  - trends.
- **Scenarios:** switching 7 h → 8 h updates the assumption and the size; uncertainty, association-not-cause and the records used are all shown.
- **Mobile at 390 px:** no overflow.

**Screenshots** (synthetic): `artifacts/m7/`: `01-risk-and-research`, `02-risk-full`, `03-scenario-adjustable` and `04-mobile-risk`.

**Research limits (documented):**
- The SCORE2 and SCORE2-OP coefficients and the Pooled Cohort Equations full text couldn't be retrieved.
- Some organ-age details came only from a tool summary.
- See `docs/risk-assessment-methodology.md` and `docs/organ-age-research.md`.

## Recorded results — M6 (2026-11-29, Windows 11, Node 22.17, synthetic data only)

**Baseline before M6** (branch `feature/m5-preventive-intelligence`): 107/107 Vitest and 19/19 Playwright locally; PR #8's CI on GitHub was green.

| Check | Result |
| --- | --- |
| `npm run check` | ✅ **119 / 119** (+12 in `tests/m6.test.ts`) |
| `npm run db:verify` | ✅ all migrations, including `meal_logs` and its RLS, apply to Postgres (PGlite) |
| `next build` | ✅ (`/app/twin`, `/app/food`, `/api/food/meals`, `/api/food/preferences`) |
| Playwright, all specs | ✅ **23 / 23** (4 M6 + 4 M5 + 5 M4 + 10 walkthrough), 2 consecutive full runs green |

**Unit coverage:**
- **Twin:**
  - clinical signals reference real biomarker ids, with provenance, freshness and document names;
  - wearables marked synthetic and stale;
  - **every relationship has a ground and a basis, and none dangles**;
  - definition links (LDL → cardiovascular);
  - curated-evidence links only to markers named in a note;
  - symptoms connect to the energy and sleep themes;
  - organ systems never carry a score.
- **Scenarios:**
  - each one has an assumption, evidence, observed data and *not predicted*;
  - no projected numbers;
  - stale data is flagged;
  - *not measured yet* when the data is empty.
- **Food:**
  - every tag's evidence note exists;
  - no calorie or nutrient numbers;
  - vegan, pescatarian, exclusions and dislikes are hard filters;
  - the cholesterol goal reorders ideas, with reasons;
  - lab context says *aren't a treatment* and *needs a professional*;
  - no weight-loss or detox wording; **no energy claims**;
  - alternatives obey the filters; the 3-day plan doesn't repeat; the shopping list has no quantities; history counts;
  - impossible restrictions leave a slot empty instead of breaking a rule.
- **Storage on Postgres:**
  - preferences and meal logs persist per profile;
  - RLS: the owner sees only their own meals, and writing to another profile is rejected;
  - deleting health data clears both, and other profiles are untouched.

**Browser coverage** (`e2e/m6.spec.ts`):
- **Twin:**
  - Liver shows the source file and result counts;
  - links are labelled *Curated evidence* and *Clarity mapping*;
  - *Data too old* on the synthetic wearables;
  - the walk scenario shows *Suppose…*, published evidence and *not predicted*, with no projection.
- **2D fallback with 3D off:** the SVG map with no canvas; Kidneys is selectable and shows UACR as not measured.
- **Food:**
  - saving Vegan + Gluten removes every meat, fish, dairy, egg and gluten idea;
  - no kcal anywhere; sources open;
  - the shopping list says *No quantities*;
  - logging an idea and your own meal updates the history counts;
  - the API rejects future dates and unknown meal ids;
  - the export includes the meals and preferences.
- **Mobile at 390 px:** no overflow on the twin or food pages.

**Screenshots** (synthetic): `artifacts/m6/`: `01-digital-twin`, `02-twin-scenario`, `03-food`, `04-food-full` and `05-mobile-food`.

**Found and fixed during M6 testing:**
- *Energy* food claims had no evidence behind them; removed, and a test now guards it.
- Steps showed as "7,454.6 a day".
- The twin's empty-patterns message.
- Playwright setup used a context without `baseURL`.

**Not verified:**
- The `meal_logs` migration on hosted Supabase (it applies on merge to `main`).
- A dietitian review of the meal ideas: they're labelled SAMPLE.
- A screen-reader pass.

## Recorded results — M5 (2026-11-29, Windows 11, Node 22.17, synthetic data only)

**Baseline before M5** (branch `feature/m4-health-intelligence`): 95/95 Vitest and 15/15 Playwright locally; PR #7's CI on GitHub was green.

| Check | Result |
| --- | --- |
| `npm run check` | ✅ **107 / 107** (+12 in `tests/preventive.test.ts`) |
| `next build` | ✅ (`/app/preventive` is partial prerender) |
| Playwright, all specs | ✅ **19 / 19** (4 M5 + 5 M4 + 10 walkthrough), 2 consecutive full runs green |

**Unit coverage of the calculation services:**
- **Change detection:**
  - a move across the lab range;
  - notable vs small, with two-sided and one-sided ranges;
  - different units are never judged;
  - a single result;
  - stale labs;
  - wearables: notable beyond the person's own spread, small, stale, not enough days;
  - reported events, determinism.
- **Correlations:**
  - average ranks for ties, Spearman ±1;
  - a strong next-day pattern found with the lag respected (n = 20, ρ < −0.9, adjusted p < 0.05);
  - unrelated data gives no clear pattern; fewer than 14 days gives not enough data;
  - seeded determinism;
  - **every template for every pair, status and direction is free of causal wording.**
- **Biological age:**
  - the seed profile is not eligible, with the exact missing markers listed;
  - a complete single-draw panel is eligible, but the estimate is withheld;
  - a single draw, ages 20–84, CRP > 0 and a known birth year are enforced;
  - `estimate` is always null.
- **Preventive view:**
  - at most 5 insights, with range crossings first;
  - provenance on every item;
  - the missing information includes the biological-age inputs and kidney UACR;
  - stale seed wearables are never described as current;
  - no causal wording; deterministic.

**Browser coverage** (`e2e/m5.spec.ts`):
- **Preventive page, starting data:** nothing to highlight, *Data too old*, *No estimate shown*, missing markers listed, no age number anywhere.
- **After a new report:** range crossings lead, at most 5 insights, published guidance labelled *not about your data*, no causal wording in the patterns, the method table and references visible.
- **Body:** completeness meter, *What this can't tell you*, a result expands to its change classification, yardstick and history chart.
- **Mobile at 390 px:** no horizontal overflow.

**Screenshots** (synthetic): `artifacts/m5/`: `01-preventive-insights`, `02-preventive-full`, `03-organ-intelligence-detail` and `04-mobile-preventive`. Regenerate them with `M5_SCREENSHOTS=1 npx playwright test e2e/m5.spec.ts`.

**Found and fixed during M5 testing:**
- Section ids with spaces broke `aria-labelledby`, so sections had no accessible name; the ids are now slugs.
- CSS capitalisation produced "Sleep And Next-Day…".
- "1 time(s)" wording.

**Not verified or deferred:**
- **A biological-age number:** deliberately withheld; needs Levine 2018 Supplement 1.
- **Reference change values:** these need biological-variation data.
- **Mobile navigation:** Preventive, Chat, Timeline and Profile are only in the desktop sidebar, not the 5-item bottom bar; this was already true of Timeline and Profile before M5.
- **Screen-reader pass.**

## Recorded results — M4 (2026-11-29, Windows 11, Node 22.17, synthetic data only)

**Baseline before M4** (branch `feat/e2e-ci`): `npm run check` passed locally (80/80), and Playwright passed 10/10. The CI run on PR #6 had **failed at type-check** on a clean checkout, because `RouteContext` types are generated by `next typegen` into the git-ignored `.next/`. It was fixed on `feat/e2e-ci` (`typecheck` now runs `next typegen && tsc --noEmit`), and the fix was reproduced locally by removing the generated types.

| Check | Result |
| --- | --- |
| `npm run check` (typegen + tsc, eslint, vitest) | ✅ **95 / 95** (+15: 11 Clarity Score, 4 access guard and doctor summary) |
| `next build` | ✅ (`/app/whatsapp` and `/app/doctor-summary` are partial prerender) |
| Playwright, all specs | ✅ **15 / 15** (5 M4 + 10 walkthrough), 3 consecutive full runs green |
| `npm run eval:engines` | Mock ✅ 4/4 cases (flag correct, no dose, no bad citations). **Gemini and LingSante skipped: no keys configured** (`docs/benchmarks/engines-2026-11-29.json`) |
| Access guard, production build | `DATA_MODE=auto` (falls back to seed), `NODE_ENV=production`: `/api/messages`, `/api/plan`, `/api/supplements`, `/api/profile/data` and the report upload return **503 `member_access_not_configured`**; `/app` shows the safe error page; the landing page and `/api/health` still work. The database URL was deliberately unreachable, and the real local database was never contacted. |

**M4 browser coverage** (`e2e/m4.spec.ts`, production server, seed mode, mock AI):
- **Clarity Score:** the ring has an accessible name; the experimental label is shown; there's an area breakdown and coverage. *Worth checking* lists LDL with its range and source. The trend is labelled as recalculated. *Why this score?* shows the arithmetic, the methodology version and the snapshot id.
- **WhatsApp-style mock:**
  - The label is visible.
  - Chips post only to `/api/ai/respond`, and the answer is labelled *Offline mock answer*.
  - Follow-up chips come from the answer; the thread is the same as Home's (`/api/messages`).
  - A forced 503 shows an error bubble.
- **Doctor-ready summary:**
  - Reached from Plan, with the standard case: latest report, plan and one simulated approval.
  - Content: flagged table, self-reported labels, SIMULATED review, the synthetic banner and sources.
  - **Print:** navigation and buttons hidden, no horizontal clipping, **exactly 1 A4 page** (counted from the generated PDF).
- **Body:** Liver detail still works.
- **Mobile at 390 px:** no horizontal overflow on Home, the chat mock or the summary; the score ring is visible.

**Screenshots** (synthetic data): `artifacts/m4/`. The files are `01-home-clarity-score`, `02-score-explanation`, `03-score-trend`, `04-whatsapp-companion`, `05-doctor-summary`, `06-print-preview` (plus `06-doctor-summary.pdf`), `07-organ-intelligence`, `08-mobile-home` and `09-mobile-whatsapp`. Regenerate them with `M4_SCREENSHOTS=1 npx playwright test e2e/m4.spec.ts`.

**Found and fixed during M4 testing:**
- The summary printed on 2 pages: the sources were too long and the header wrapped. It was restructured into compact sources and a 2-column header.
- Printed URLs broke mid-word; they now break only after a slash.
- The Home composer, sticky from the first view, covered the score and flags; it's now in flow until a conversation starts.
- The flags panel stretched when *Why this score?* opened, and area names wrapped at mid widths.
- A Playwright race: files were chosen before the composer hydrated. Both specs now wait for the page to settle.

**Not verified:**
- Live Gemini and LingSante: no keys.
- The access guard against a reachable production database: deliberately not run against the real local database.
- Print in browsers other than Chromium, and on paper.
- Screen reader pass.

## Recorded results — Playwright walkthrough + CI (2026-11-27)

| Check | Result |
| --- | --- |
| `tsc`, `eslint` | ✅ clean |
| `vitest run` | ✅ 80 / 80 |
| `playwright test` | ✅ **10 / 10**, about 17 s, then 3 more full runs all green (no flakes) |

Walkthrough coverage: landing → app; report and Apple Health upload; one next move with disclaimer; follow-up question; duplicate upload blocked; three bad files; Insights counts, grouped sources and a user correction (no false flag warning); `?q=` asked once and cleared; Body kidneys "Not measured"; Plan done/skip/refresh with the skip reason; Discover mock booking and supplement suggestions (no duplicates); doctor 401 for members, wrong code rejected, approve refused without a dose, approve with dose visible to the member and on the timeline; Profile reset.

Bug found by the walkthrough and fixed: choosing the **same file again** in the Home composer did nothing (the input kept its value, so no change event fired). That's exactly what a presenter does after "You've already uploaded this report". The input is now cleared after each pick.

## Recorded results — 7-point local walkthrough (2026-11-27, `npm run demo`, seed mode, synthetic files only)

| # | Area | Result |
| --- | --- | --- |
| 1 | Home: upload PDF + Apple Health XML, ask | ✅ 21 results, 5 flagged, answer follows; "Imported 56 daily wearable values"; follow-up question answered |
| 2 | Insights: expand, correct, ask | ✅ expand shows sources; correcting Ferritin 13→16 moves it into range (4 flagged everywhere: Insights, Plan, Discover, Timeline); "Ask Clarity about this" asks on Home |
| 3 | Body: systems, 2D | ✅ Liver/Kidneys detail; urine ACR listed as *Not measured*; 3D figure renders, 3D off → 2D map |
| 4 | Plan: done/skip/refresh | ✅ statuses and history recorded; skipped step lowered with a visible reason |
| 5 | Discover: book, supplements | ✅ mock booking; Vitamin D + soluble fibre await review; no iron after the Ferritin correction; re-check doesn't duplicate |
| 6 | Doctor | ✅ wrong code rejected in the UI; signed-in review via API: 401 without session, 400 approve without dose, 200 approve/reject; member side shows dose, note and "simulated" labels; timeline records both |
| 7 | Bad files | ✅ all five `samples/invalid/` files plus an XML in the PDF picker give specific messages |

Bugs found and fixed:
- After a user correction, the lab's printed flag still produced "flagged low on the report but within the printed range". The flag described the value as first read, so it's now ignored once corrected (test added).
- `/app?q=…` kept `q` in the address bar, so a refresh asked the same question again. It's now cleared once asked.
- One skip had no effect (only 2+ did), though the Plan page says skipped steps are de-prioritised. One skip now lowers the step a little, with a reason shown (test added).
- Copy: "1 result(s)" → proper singular/plural; "my kidneys results" → "Ask Clarity about these results"; steps shown as "5,950".
- Layout/sources: expanding one insight card no longer stretches its neighbour; a source page used for several sections is listed once, with its sections.

Not a bug: in a *hidden* browser pane, streamed pages aren't revealed until a frame is painted, so the 3D orb/body appear only once the pane is visible.

## Recorded results — demo readiness (2026-11-27)

| Check | Result |
| --- | --- |
| `tsc`, `eslint` | ✅ clean |
| `vitest run` | ✅ **78 / 78** (80 after the walkthrough fixes above) (adds 4 demo tests: seed reset restores state and allows re-upload; database reset refused by default; database reset with `DEMO_RESET_ALLOWED=true` wipes and re-seeds on PGlite; warm-up saves no messages) |
| `npm run demo` | ✅ healthy in seed mode; warm-up 771 ms cold (embedding model 720 ms), 18 ms warm; 8 pages pre-rendered in 48–248 ms; access code never printed |
| Reset over HTTP (seed) | ✅ duplicate upload → 409; reset without `confirm` → 400; reset → 200; same upload afterwards → 201 |
| Reset in the browser | ✅ Profile → Reset demo → confirm → "Demo reset to its starting synthetic state."; records back to the seeded history only |

## Recorded results — motion pass (2026-11-27)

| Check | Result |
| --- | --- |
| `tsc`, `eslint` | ✅ clean |
| `vitest run` | ✅ **74 / 74** (adds report-summary tests) |
| `next build` | ✅ |
| Landing intro (1280 px, visible pane) | ✅ `line-up` / `fade-up` / `orb-in` attached; settle to identity transform, opacity 1, no blur within 5 s. In a *hidden* pane Chromium pauses CSS animations; fast-forwarding them confirmed the same end state, so nothing can stay hidden |
| Hero orb scroll | ✅ at 500 px scroll: scale 0.73, drifted, opacity ≈0.48 |
| Hand-off orb | ✅ fades in on approach (≈0.57 → 1); state listening → thinking → answering with the active step; scrolling back up returns to listening |
| Results reveal (synthetic PDF via the companion upload input) | ✅ "Report read: 21 results, 5 outside your lab's range"; counts 21 / 15 / 5; 5 flagged rows; 5 markers mid-glide at 2 s; overview answer follows |
| Reduced motion | ✅ marker glide duration ≈0 and delay 0 |
| 390 px | ✅ reveal stacks, no horizontal overflow |

## Recorded results — M3 (2026-11-27, Windows 11, Node 22.17)

| Check | Result |
| --- | --- |
| `tsc --noEmit`, `eslint` | ✅ 0 errors, 0 warnings |
| `vitest run` | ✅ **71 / 71 passed**, 5 files; 5 consecutive clean runs on the final code |
| `next build` | ✅ (includes `ƒ Proxy`) |
| Browser checks | Production build, **seed mode (synthetic data only)**, see below |

### The intermittent DB test: root cause (not a timeout)

- Earlier a single Drizzle/PGlite test failed once in about five runs. I first raised its timeout to 90 s, which was **wrong**: under deliberate load the failures still happened, within 1–2 s, with `RangeError: Array buffer allocation failed` / `PGlite failed to initialize properly`.
- **Cause:** the repository contract tests created a fresh in-process Postgres (a large WASM memory reservation) for every test and never closed them.
- **Fix:** one shared instance per file, reset between tests (`resetDatabase`: truncate and reseed). The 90 s timeout was reverted.
- **After the fix:** 8/8 normal runs pass, and **6/6 pass with two suites running in parallel**.
- **Still possible:** with three full suites in parallel and only ~4 GB RAM free (Docker running two Supabase stacks), PGlite can still fail to allocate. That's an environment limit; CI runs one suite.

### New tests (M3)

- **Reviewer sessions:** sign/verify; tampered payload or signature; wrong secret; expired; non-reviewer role; garbage. A strong `SESSION_SECRET` is required in production. The access code is disabled unless configured and compared exactly. The rate limit is 5 attempts per minute.
- **Proxy:** pages redirect to `/doctor/sign-in?next=…`; `/api/doctor/*` returns 401; a valid cookie passes and a tampered cookie is redirected.
- **Real-world report layouts (synthetic values):** thousands separators (`7,450`), unit and range in one run, labelled ranges (`< 130 Optimal`), urine microscopy not mapped to blood codes, month-name dates, decimal commas.
- **Unit conversions:** `cells/cmm`, `lakhs/cmm`, `μIU/mL`, `mm after 1hr`; number parsing (`11,860` = 11860, `5,2` = 5.2, `1234,567` treated as ambiguous).

### Bug found by a real (user-uploaded) report, fixed with synthetic fixtures

`11,860` was stored as **11.86**: the comma was read as a decimal point, so the value was 1000× too small. Fixed and regression-tested. No real values were copied into code or tests. Any report uploaded before this fix should be deleted and uploaded again.

### Browser verification (production build, `DATA_MODE=seed`, synthetic data)

| Page / flow | 390 px | Desktop | Observed |
| --- | --- | --- | --- |
| Landing | ✅ no overflow; steps static (no pin) | ✅ pin + step sequence (opacity 1 / 0.25 / 0.25 → progresses) | WebGL orb hero |
| Home | ✅ | ✅ | WebGL orb after hydration; thread restored; colour-managed shader |
| Insights | ✅ | ✅ | Cards, range rails, sparklines, wearable charts |
| Body map | ✅ 2D first, then 3D once three.js loads | ✅ 3D figure | Selecting Kidneys updates the panel; evidence links |
| Plan | ✅ no overflow | — | Next move on coral-tinted tide panel; "Mark done" → Done + Recent activity |
| Profile | ✅ no overflow | — | Routine saved; synthetic Apple Health file deleted via two-step confirm; 3D switch persisted |
| 3D off | ✅ | — | Body map falls back to the 2D SVG |
| Reduce motion | ✅ | — | Orb uses the CSS version; animation duration ≈ 0 |
| Doctor | ✅ | — | No session → `/doctor/sign-in?next=/doctor`. Over HTTP: wrong code 401, right code 200 + HttpOnly cookie, workspace "Signed in as Dr. Demo Reviewer (simulated)", review accepted, sign-out → redirect, 6th rapid attempt → 429 |

Note: the browser pane was hidden during testing, so hydration and lazy chunks were throttled (5–20 s). Timings here are not representative of a visible tab.

### Not tested yet (M3)

- Real mobile hardware (only the 390 px emulation was used); GPU-less devices beyond the 3D-off switch.
- Screen-reader pass (planned for M5).
- Migrations from this branch on the hosted Supabase project (applied only when merged).

## Recorded results — M2 (2026-11-27, Windows 11, Node 22.17)

| Check | Result |
| --- | --- |
| `tsc --noEmit`, `eslint` | ✅ 0 errors, 0 warnings |
| `vitest run` | ✅ **62 / 62 passed**, 4 files |
| `next build` | ✅ |
| Migrations on **real Supabase Postgres 17** (`supabase db start`) | ✅ all 8 migrations applied from scratch (`supabase db reset`), including pgvector in the `extensions` schema and every RLS migration |
| RLS on real Supabase (`authenticated` role with JWT claims) | ✅ the owner sees only their 9 results and 1 profile; `anon` sees 0 health rows but can read the shared events |
| Retrieval benchmark | ✅ see [docs/RETRIEVAL_BENCHMARK.md](docs/RETRIEVAL_BENCHMARK.md) |
| Engine evaluation | Mock: 4/4 cases OK (correct flag, no dose in output, 0 unsupplied citations, next move matches). **Gemini and LingSante: skipped, no API keys.** |

### New tests (M2)

- **Evidence integrity**: every note cites a recorded https source with a date or date note; blocked sources are never cited; embeddings are in sync with the catalogue text; no doses in notes.
- **Retrieval**: lexical retrieval plus filters; real MiniLM semantic retrieval on a paraphrased question; pgvector vector, full-text and filtered hybrid on Postgres.
- **Biomarker intelligence**: SI/conventional conversions (creatinine, glucose, HbA1c affine formula, vitamin D, µg→ug); refuses ambiguous (urea mg/dL) and unknown units; implausible values, same-day conflicts, qualified values, missing ranges; cross-unit history with provenance; refuses unsafe comparisons.
- **Organ systems**: partial or complete or no-data states, missing markers, next steps, evidence, no scores or diagnostic language; "Not enough data" rather than normal.
- **Recommendations**: consolidated professional action first when flagged; safety-first even when lifestyle actions score higher, until marked done; uses goals and wearables; fallback; adaptation after two skips.
- **AI turn**: citations are a subset of the supplied sources; deterministic next move; at most 3 supporting actions.
- **Safety regression**: lab concentrations (`13 ug/L`, `124 g/L`, `38 U/L`) survive; doses (`65 mg a day`, `200 mg/day`) are removed.
- **Supplements**: eligible categories only, once, no dose; approval requires a dose (zod); reject clears the dose; reviewer queue.
- **Events**: personal ranking with explanation; mock booking.
- **Plans and timeline**: supersede, complete or skip, history, adaptation, every timeline kind; Drizzle M2 operations on Postgres; **atomic profile + timeline update** (forced failure rolls back).

### End-to-end synthetic journey: database mode against local Supabase (dev server)

| Step | Observed |
| --- | --- |
| `/api/health` | `mode: database`, "Connected to Postgres" |
| Upload synthetic PDF and Apple Health XML | 21 results (2026-10-14); 56 daily wearable values |
| Ask "Why am I tired in the afternoons?" | Next move "Book a GP appointment to go through your flagged results" (safety first, 5 flagged); 3 supporting actions in distinct categories; 3 citations, all from the 8 supplied sources; question-specific sleep chunks retrieved through pgvector; 0 safety interventions |
| Generate plan → complete primary, skip one supporting | Statuses saved; invalid body → 400; the next plan's primary moves to "Swap one lunch… fibre-rich option" |
| Supplements | 3 pending categories (vitamin D, iron, soluble fibre), no doses; approve without dose → 400; approve with dose → `approved`, `simulated: true` |
| Event request, then a duplicate | 201 mock request, then 409 |
| Goal removed then re-added | Both logged in `health_timeline_events` |
| Screens at 390 px | Body, Plan, Discover, Doctor, Timeline and Insights render database data; no horizontal scroll on Body |

### Bugs found and fixed during M2 testing

1. **Safety filter redacted lab values.** "13 ug/L" was treated as a dose. Found by the engine evaluation; fixed, with a regression test.
2. **Professional review outranked.** A tiredness question let a lifestyle action outrank the flagged-results action. Now safety-first, with a test.
3. **Question-specific evidence crowded out** by recommendation evidence. Fixed with a slot budget.
4. **Non-atomic goal update.** A goal could change without its timeline note being written. Now transactional, with a test.
5. **Stale instances on dev hot reload.** Cached repositories and retrievers kept old methods. Only state is cached now.
6. **Advisor finding on production (M1)**: RLS helper functions were callable over RPC. Hardened in a new migration and verified on Supabase PG17 (see SECURITY.md).

### Not tested yet (M2)

- Live Gemini and LingSante calls (no keys).
- Migrations on the hosted Supabase project (only runs once PR #1 merges into `main`; preview branches are disabled).
- Retrieval quality on a larger, independently labelled query set.

## Recorded results — M1 checkpoint (2026-11-27, Windows 11, Node 22.17)

All results below were produced in this environment. Nothing is estimated.

| Check | Result |
| --- | --- |
| `tsc --noEmit` | ✅ 0 errors |
| `eslint` | ✅ 0 errors, 0 warnings |
| `vitest run` | ✅ **39 / 39 passed**, 3 files |
| `npm run db:verify` | ✅ migrations applied. Seed run 1 inserted 2 profiles, 1 document, 9 biomarkers, 70 wearable rows, 2 symptoms, 5 catalogue items, 4 events. Seed run 2 inserted 0 rows (idempotent). |
| `next build` | ✅ compiled; `/app/*` pages partially prerendered, `/api/*` dynamic |

### Unit / integration coverage (39 tests)

- **Upload validation (4)**: real PDF accepted; text renamed `.pdf` rejected by magic bytes; wrong extension, empty and oversized files rejected (413); filename path and control characters stripped.
- **PDF extraction (6)**: all 21 lines of the synthetic report extracted with exact value, unit, range and flag; `>90` kept as qualified (numeric null); ambiguous `03/04/2026` date not guessed; flag/range disagreement warned; unknown test kept with `code=null`; space-separated rows; scanned PDF gives `pdf_no_text_layer`; truncated PDF rejected; duplicate upload gives 409.
- **Apple Health (4)**: daily aggregation; iPhone + Watch dedup (5,500 steps, not ~10,450); sleep sums asleep stages only (375 min, Awake/InBed excluded); HR avg/min/max; kJ→kcal; unsupported unit skipped; malformed XML and wrong root rejected; re-upload upserts.
- **Environment (2)**: offline-safe defaults; secret values never appear in validation errors.
- **Context (2)**: no names or IDs sent to engines; overlapping seed and import data produces one value per day (regression test for a bug found during manual testing).
- **Mock engine (2)**, **safety validator (1)**: doses, diagnosis sentences and unsupplied citations removed; flag never lowered; disclaimer present.
- **AI service (3)**: mock mode makes **zero `fetch` calls**; Gemini without a key falls back with a visible notice; invalid engine output falls back, and errors when fallback is disabled.
- **Adapters (3)**: honest unavailability; LingSante request shape verified against a stubbed HTTP response; JSON extraction.
- **Data (10)**: migrations and seed on Postgres; synthetic/SAMPLE labelling; repository contract run against **both** Seed and Drizzle (PGlite) implementations (profile isolation, original-value round trip, wearable upsert, deletion pathway); unreachable DB falls back to seed; logger drops sensitive fields.

### Manual end-to-end (dev server, seed mode, mock AI)

| Scenario | Observed |
| --- | --- |
| `GET /api/health` | `mode: seed` with reason "DATABASE_URL not set"; Gemini/LingSante reported unavailable with reasons; mock selected |
| Upload synthetic report | 201; 21 results; collected 2026-10-14; flagged FERRITIN↓ ALT↑ CHOL_TOTAL↑ LDL↑ VITD25OH↓ |
| Upload same report again | 409 duplicate |
| Scanned PDF / fake PDF / no file | 422 `pdf_no_text_layer` / 415 `content_mismatch` / 400 `missing_file` |
| Upload Apple Health XML / malformed XML | 201 / 422 `xml_malformed` |
| `POST /api/ai/respond` | mock engine, next move "Book a GP chat about your low ferritin", professional flag with 5 deterministic reasons, disclaimer present |
| Invalid JSON body to AI route | 400 with a helpful message |
| `/app/insights` after uploads | Shows uploaded results with "was X on 2026-04-08" trends, provenance tags and 7-day wearable averages, which confirms API routes and pages share one repository |
| Home at **390×844** | Renders; `scrollWidth == clientWidth` (no horizontal scroll); companion flow works |
| Home at 1280×800 | Sidebar layout; concise next-move card with details collapsed |
| Browser console | No errors |

### Bug found and fixed during testing

The 7-day wearable average mixed seed data and imported Apple Health data on overlapping days, giving a wrong steps average. Fixed in `ai/context.ts` (one value per metric per day; an import outranks the seed) and covered by a regression test.

## Not tested yet (honest gaps)

- **Real Supabase**: no `DATABASE_URL` available. Migrations and RLS were verified on PGlite (Postgres 17) with a stub `auth.uid()` that mirrors Supabase's implementation, not on a hosted Supabase project.
- **Live Gemini and LingSante calls**: no keys. The adapters are covered only by offline and stubbed tests.
- **Real lab PDFs and real Apple Health exports**: only synthetic files have been tested. Large exports (>50 MB) are not supported yet.
- Reduced-motion, WebGL fallback and a formal accessibility audit are scheduled for M3.10.
