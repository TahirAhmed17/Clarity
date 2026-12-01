# Implementation plan

Work proceeds M1 → M2 → M3. The product owner asked (2026-11-27) to continue without waiting for approval at each checkpoint, stopping only for blockers.

## M1 — Foundation ✅ ([PR #1](https://github.com/TahirAhmed17/Clarity/pull/1))

| Phase | Delivered |
| --- | --- |
| M1.1 Setup | Next 16.4, TypeScript, Tailwind 4, folder architecture, validated env, base components |
| M1.2 Database | Drizzle schema; migrations in `supabase/migrations` (with RLS); idempotent seed; seed-data fallback |
| M1.3 Demo data | Synthetic profile and reviewer, reports, generated PDF, Apple Health XML, wearables, catalogue, events |
| M1.4 Ingestion | PDF → biomarkers (originals preserved), scanned-PDF detection, Apple Health streaming parser, validation |
| M1.5 AI foundation | `AIEngine` with Gemini, LingSante (experimental) and Mock; shared schemas; safety layer |
| M1.6 Shell | `/`, `/app/*`, `/doctor` |

## M2 — Health intelligence ✅ (branch `feat/m2-health-intelligence`)

| Phase | Delivered | Where |
| --- | --- | --- |
| M2.1 Curated knowledge | 22 verified sources, 41 paraphrased notes; blocked sources recorded | `src/data/evidence/`, [docs/EVIDENCE.md](docs/EVIDENCE.md) |
| M2.2 RAG + benchmark | MiniLM embeddings; `Retriever` interface; pgvector, in-memory and Qdrant implementations; benchmark found **pgvector, vector mode** best | `src/server/evidence/`, [docs/RETRIEVAL_BENCHMARK.md](docs/RETRIEVAL_BENCHMARK.md) |
| M2.3 Hybrid engines | Gemini and LingSante share one prompt, schema, evidence and safety; evaluation mode on identical synthetic cases | `src/server/ai/evaluation.ts`, `npm run eval:engines` |
| M2.4 Biomarker intelligence | Definitions with validated unit conversions, ambiguity refusal, plausibility checks, conflict and missing-data detection, unit-safe history with provenance | `src/server/biomarkers/` |
| M2.5 Organ & systems | 6 systems, many-to-many mappings, measurements, observations, trends, evidence, missing markers, limitations, next steps. No scores. | `src/server/systems/` |
| M2.6 Contextual reasoning | Engine gets goals, symptoms, routine, current and previous values, wearables, systems, the recommendation and retrieved evidence. Output in 6 sections plus sources. | `src/server/ai/service.ts` |
| M2.7 Recommendations | Deterministic ranking (relevance, evidence, safety, feasibility), safety-first professional action, adaptation to skips, 1 primary + ≤3 supporting | `src/server/recommendations/` |
| M2.8 Supplements | Eligible category only, never a dose; simulated reviewer (pending, approved with dose, changed, rejected) | `src/server/supplements/`, `/doctor` |
| M2.9 Events | Per-user relevance with explanations; SAMPLE listings; mock request-to-book with duplicate guard | `src/server/events/`, `/app/discover` |
| M2.10 Timeline | Unified timeline across all sources; report-to-report changes; goal and routine change log (atomic); plan adaptation | `src/server/timeline/`, `/app/timeline` |

## M3 — Premium experience ✅ (branch `feat/m3-premium-experience`, depends on M2 / PR #2)

| Phase | Delivered | Where |
| --- | --- | --- |
| M3.1 Design system | Tide panel, flatter cards, sentence-case labels, validated chart tokens; template tells removed | `globals.css`, `components/ui/primitives.tsx`, DESIGN_SYSTEM.md |
| M3.2 Signature orb | R3F shader orb with 5 eased states; lazy three.js; CSS fallback (no WebGL, 3D off, reduced motion) | `components/orb/` |
| M3.3 Home | Conversation thread restored from the DB, inline uploads that trigger an overview, `?q=` deep links, orb state machine | `components/features/companion*.tsx` |
| M3.4 Insights | Biomarker cards: range rail against the lab band, sparkline history, change, evidence, corrections; wearable charts with tooltips and table view | `components/charts/`, `server/insights/view-model.ts` |
| M3.5 Body | Stylised 3D figure with system markers (drag to rotate); 2D SVG fallback; keyboard-friendly system list | `components/body/` |
| M3.6 Plan & Discover | Next move on the tide panel, completion and skips, personal event relevance | `app/app/plan`, `app/app/discover` |
| M3.7 Timeline & profile | Goals and routine editing (logged), per-value correction keeping the original, per-file deletion, display preferences | `app/app/profile`, `/api/biomarkers/[id]`, `/api/documents/[id]` |
| M3.8 Doctor | Signed reviewer session (HMAC cookie), access code, rate limit, `proxy.ts` gate plus server-side re-checks | `server/auth/`, `src/proxy.ts`, `/doctor/sign-in` |
| M3.9 Landing | Editorial hero with the orb; one GSAP scroll moment (desktop only); features, FAQ, sample profile, CTA to `/app` | `app/page.tsx`, `components/landing/` |
| M3.10 Testing | See TESTING.md, M3 section | — |

## Between M3 and M4 (open PRs)

| Work | PR | State |
| --- | --- | --- |
| Motion pass | [#4](https://github.com/TahirAhmed17/Clarity/pull/4) | Merged |
| Demo readiness (`npm run demo`, warm-up, Reset demo, demo script) and walkthrough fixes | [#5](https://github.com/TahirAhmed17/Clarity/pull/5) | Open, stacked on the motion branch |
| Playwright walkthrough + GitHub Actions CI | [#6](https://github.com/TahirAhmed17/Clarity/pull/6) | Open, stacked on #5 |

## M4 — Useful, explainable, reliable (branch `feature/m4-health-intelligence`, stacked on #6)

Scope set by the product owner on 2026-11-29. This replaces the earlier proposed M4/M5 ("production readiness"), whose items move to *Later* below.

| Phase | Delivered | Where |
| --- | --- | --- |
| M4.1 Clarity Score | Deterministic, versioned (`clarity-score-0.1-experimental`), 0–100 or *insufficient data*. Six areas, of which five are scored; coverage, confidence and freshness are shown; missing data is never zero or normal; flagged results sit beside the score; a 7-day trend recalculated on read and labelled as such; active days instead of a streak; *Why this score?* with the real arithmetic. No migration. | `src/server/score/`, `components/features/clarity-score-card.tsx`, [docs/clarity-score-methodology.md](docs/clarity-score-methodology.md) |
| M4.2 WhatsApp-style mock | `/app/whatsapp`: phone frame, bubbles, typing state, follow-up chips from the answer, error state, visible *not connected to WhatsApp* label. Reuses `/api/ai/respond` and the same stored thread as Home. | `app/app/whatsapp`, `components/features/whatsapp-chat.tsx` |
| M4.3 Doctor-ready summary | `/app/doctor-summary`, linked from Plan: flagged results with range, earlier value and source; within-range and not-compared results; self-reported symptoms and goals; the plan; supplement review status (labelled simulated); records used; sources. Print CSS; **one A4 page** for the standard synthetic case (checked by Playwright). | `server/summary/`, `app/app/doctor-summary` |
| M4.4 Access control | Audit in SECURITY.md. New fail-closed guard: a production server on a real database refuses member data (503) until member sign-in exists, unless `ALLOW_SHARED_DEMO_PROFILE=true`. `/app` error boundary. | `server/auth/member-access.ts`, `server/session.ts` |
| M4.5 AI and offline verification | Offline seed mode was verified end to end. Gemini and LingSante are **unverified** because no keys are configured; `npm run eval:engines` reports them as skipped. | TESTING.md |

**Stop at the M4 checkpoint for approval before M5.**

## M5 — Preventive health intelligence (branch `feature/m5-preventive-intelligence`, stacked on M4 / PR #7)

Approved by the product owner on 2026-11-29.

| Phase | Delivered | Where |
| --- | --- | --- |
| M5.1 Organ Intelligence | Extends the existing Body view, with no organ scores. It adds: a core-markers completeness meter; the latest-results date and age; each result expands to its history sparkline and the M5.2 change classification, with the yardstick it was judged against; and an explicit *What this can't tell you* section. | `components/body/body-explorer.tsx`, `app/app/body` |
| M5.2 Change detection | Labs: moved across the lab range, notable (≥ 25% of the range width, or ≥ 20% of a one-sided limit), small, can't compare (different units), or measured once; stale after a year. Wearables: last week vs the one before, notable only beyond the person's own day-to-day spread; stale after 14 days. Symptoms and goal changes listed as *You told us*. | `server/preventive/changes.ts`, [docs/change-detection-methodology.md](docs/change-detection-methodology.md) |
| M5.3 Correlations | 4 pre-registered daily pairs (including next-day lags); Spearman ρ, a seeded permutation test and Bonferroni correction; at least 14 aligned days. Wording comes from non-causal templates (tested); published guidance is kept separate. Lab results are never correlated (too few repeats). | `server/preventive/correlations.ts`, [docs/correlation-methodology.md](docs/correlation-methodology.md) |
| M5.4 Biological age | Methodology researched from the primary papers. Phenotypic Age eligibility is enforced: 9 markers, one draw, CRP > 0, age 20–84. **No number is shown**, because the published equations disagree and the definitive supplement couldn't be verified. | `server/preventive/biological-age.ts`, [docs/biological-age-methodology.md](docs/biological-age-methodology.md) |
| M5.5 Preventive insights | `/app/preventive`: up to 5 prioritised insights, the next move, what changed, patterns, the biological-age status and inputs, and the missing information worth adding. Each item carries provenance. | `server/preventive/dashboard.ts`, `app/app/preventive` |

**Stop at the M5 checkpoint for approval before M6.**

## M6 — Digital twin and food intelligence (branch `feature/m6-digital-twin-food`, stacked on M5 / PR #8)

Approved by the product owner on 2026-11-29.

| Phase | Delivered | Where |
| --- | --- | --- |
| M6.1 Digital twin | One profile-scoped model built on read; it **references** canonical records (biomarker and document ids) with provenance, freshness and stale flags. No twin table. | `server/twin/digital-twin.ts`, [docs/digital-twin-architecture.md](docs/digital-twin-architecture.md) |
| M6.2 Relationships | Every link has a ground (definition, record link, curated evidence, documented theme mapping, your-data association) and a basis; a test rejects dangling links | same |
| M6.3 3D twin | `/app/twin` reuses the 3D/2D `BodyMap` and reads only from the model: linked measurements, how they connect to the person, why they belong to a system, whole-body signals. The 2D fallback is tested. | `components/twin/twin-explorer.tsx`, `app/app/twin` |
| M6.4 Scenarios | Three "what if" views: your data / assumption / published evidence / not predicted. No projected values (tested). | `server/twin/scenarios.ts` |
| M6.5 Food intelligence | 19 SAMPLE meal ideas; hard dietary filters; evidence-backed reasons; cholesterol goal focus only; lab results add context, never a diet; alternatives, a 3-day plan, a shopping list without quantities, meal history. **One new table, `meal_logs`, with owner-only RLS; preferences live in the existing `profiles.preferences`.** | `server/food/engine.ts`, `data/food/catalogue.ts`, `app/app/food`, `/api/food/*`, [docs/food-intelligence-methodology.md](docs/food-intelligence-methodology.md) |

**Migration note:** M6 adds `meal_logs` and its RLS policy (`20261129160722_meal_logs.sql`, `20261129160729_rls_meal_logs.sql`). Both are additive. They reach the hosted Supabase project only when this work merges into `main`.

**Stop at the M6 checkpoint for approval before M7.**

## M7 — Advanced preventive intelligence (branch `feature/m7-advanced-preventive`, stacked on M6 / PR #9)

Approved by the product owner on 2026-11-29. Research-led; **no new numbers were added**, deliberately.

| Phase | Delivered | Where |
| --- | --- | --- |
| M7.1 Validated risk tools | Researched QRISK3, SCORE2, SCORE2-OP and the Pooled Cohort Equations from their sources. A versioned registry records each tool's population, outcome, inputs, exclusions, oversight, method status and licence. Eligibility is enforced, an estimate needs eligibility **and** verified equations **and** a permitting licence, and none qualifies, so the supported risk factors are shown instead. | `server/risk/registry.ts`, [docs/risk-assessment-methodology.md](docs/risk-assessment-methodology.md) |
| M7.2 Organ-age research | Oh et al. 2023 (*Nature*) needs about 4,979 plasma proteins, not routine labs, so **no organ age**; Organ Intelligence stays score-free | `server/risk/organ-age.ts`, [docs/organ-age-research.md](docs/organ-age-research.md) |
| M7.3 Scenarios | Adjustable assumptions (precomputed on the server), records used, the size of the change as behaviour arithmetic (e.g. minutes a week), uncertainty, association vs cause, *not predicted* | `server/twin/scenarios.ts` (`scenarios-0.2`), `/app/twin` |
| M7.4 Advanced dashboard | `/app/risk`: professional guidance first; validated tools (*Not calculated*, with reasons); risk factors Clarity can see and those it doesn't collect; organ intelligence and organ-age status; biological age with no invented history; longitudinal trends; scenarios. Validated and experimental features are labelled differently. | `app/app/risk` |

No migrations. **Stop at the M7 checkpoint.**

## Local review (after M7, 2026-11-29)

Hosted locally (production build, `npm run demo`, seed mode) and every page reviewed at desktop and phone widths.

| Change | Why |
| --- | --- |
| **Digital twin merged into Body**: connections per system, whole-body signals and scenarios now sit on `/app/body`; `/app/twin` redirects | Two pages with the same body map and per-system markers |
| **Risk and research merged into Preventive**: validated tools, risk factors, and *Age estimates* (biological and organ age together); `/app/risk` redirects | It repeated biological age, trends and organ systems from Preventive |
| **Grouped navigation**: *Your health / Go further / Your records / Demos*; on phones, 4 tabs plus **More** | 12 flat items on desktop; on phones 7 pages were unreachable |
| **Synthetic wearables anchored to yesterday** (28 days); tests pin 2026-10-20 / 14 days via env | The demo showed "Data too old" everywhere; sleep couldn't be scored and correlations had too few days |
| Timeline now includes **value corrections** and **logged meals** | They were missing from the shared history |
| Launcher pre-renders all 14 pages; wearable change text uses whole steps and thousands separators | Small polish found while reviewing |

## Phase 1 — Accounts and onboarding (branch `feature/phase1-auth`, 2026-12-01)

Supabase email auth (sign-up, verification, sign-in, sign-out, forgot and reset password), Google via Supabase (verified up to the provider redirect), one profile per auth user, a six-step skippable onboarding, protected pages and APIs, an RLS hardening migration, PGlite RLS tests, and real-auth Playwright tests on an isolated Supabase stack. Not included: Vercel, MFA, account deletion, a reviewer role from a claim.

## Later: production readiness (moved from the earlier M4/M5 proposal)

1. ~~**Supabase Auth** for members~~: done in Phase 1. Still to do: a reviewer role from a profile or claim.
2. Shared-store rate limiting on AI, upload and auth routes.
3. OCR behind `OcrProvider`, once the provider is chosen.
4. Apple Health `export.zip` with streaming upload.
5. Security headers and CSP.
6. Accessibility audit and performance budget; error monitoring (no health payloads); runbook; Vercel setup (no deployment without approval).

## Cross-cutting items before any real user data or public deploy

- ~~**Supabase Auth**: replace `getCurrentProfileId()`~~: done in Phase 1 (`requireProfileId()`).
- Rate limiting on AI and upload routes.
- OCR provider decision (see CONTEXT.md).
- Large Apple Health exports (>50 MB, `export.zip`).
- Live verification of Gemini and LingSante (needs keys); re-run `npm run eval:engines`.
