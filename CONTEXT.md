# CONTEXT — project brain

Read this first when resuming work. Keep it current.

## What Clarity is

A hybrid AI companion and health intelligence dashboard. You talk to a conversational orb and get structured results. Philosophy: do the complexity behind the scenes and show **one clear next move**, with understandable evidence and room to explore.

## Where we are (2026-12-01)

- Repo: `TahirAhmed17/Clarity`. **Everything is merged: PRs #1–#16 are on `main`** (M1–M7, local review, Phase 1 accounts, the collection-date and range-parser fixes, and the demo sprint). There are no open PRs. Start new work from `main` on a fresh branch.
- **Phase 1 (accounts and onboarding)** is on `main` (PR #15): Supabase email and password auth, Google via Supabase, onboarding, protected routes and RLS hardening. See *Phase 1 decisions* below.
- **Demo sprint** is on `main` (PR #16): personal details and BMI from a confirmed report header, *Today's 3* on Home, Insights renamed Results, and the medication question handoff to the doctor summary. See `docs/DEMO_SPRINT.md` and `docs/PITCH_DECK.md`.
- **Telegram, voice, photo reading and languages** (2026-12-13, branch `feature/telegram-voice-photo`): see `docs/VOICE_PHOTO_TELEGRAM.md`. The bot is demo-mode only by design. The medicine rule now covers supplement amounts, and there's an emergency rule. A MedGemma 2 adapter exists but hasn't been run against the real model.
- What's next is production readiness: hosting (Vercel and production configuration), a shared rate-limit store if more than one server runs, and a full Google sign-in check.
- **Supabase GitHub integration** is connected to project `tothtmanjqtfgfzpginm`. *Preview branches are disabled*, so migrations only run when a PR merges into `main`. All 9 migrations are live (verified 2026-11-27). M4 and M5 add no migrations; **M6 adds `meal_logs`** (additive, owner-only RLS).
- The product owner builds continuously, but **merges and deployments need their explicit approval**. Hosting is on hold (demo runs locally).
- **AI keys:** a Gemini key is set in `.env.local` (2026-12-01), with `AI_ENGINE=gemini` and `GEMINI_MODEL=gemini-3.5-flash-lite` since 2026-12-13 (`gemini-3.5-flash` before that). Verified with `npm run eval:engines`: 4/4 synthetic cases OK, no safety rewrites needed (`docs/benchmarks/engines-2026-12-01.json`). If Gemini fails, the app falls back to the offline mock. LingSante is still unverified (no OpenRouter key).
- **Local data caution:** the local Docker database contains a real lab report the product owner uploaded while testing. Never reset that database, and never display or copy its values. Test with `DATA_MODE=seed` (synthetic only).

## Confirmed product decisions (from the brief)

Hybrid companion + dashboard · orb + structured results · contextual interpretation with curated evidence retrieval · minimal progressive onboarding · concise overview with expandable detail · 3D organ overview + cards (M3) · longitudinal timeline · premium, bright, editorial UI · Clarity independent, Tafasa configurable.

## Engineering decisions

| Decision | Why |
| --- | --- |
| Next 16.4 with Cache Components | Data reads `await connection()` and sit inside `<Suspense>` (`loadPageData()`). Bundled docs in `node_modules/next/dist/docs/` are authoritative. |
| Migrations live in `supabase/migrations/` (drizzle-kit `prefix: "supabase"`) | The Supabase GitHub integration and `supabase db push` apply exactly what tests run. `npm run db:migrate` uses the Supabase CLI so there is **one** migration tracker. |
| PGlite + pgvector + a stub `auth.uid()` for tests | Runs real migrations and RLS policies on Postgres with no credentials |
| Local Supabase uses ports 553xx (`supabase/config.jsonc`) | Another local Supabase project on this machine uses the defaults |
| Only the DB connection and seed store are cached on `globalThis`; repositories and retrievers are built per call | Caching instances kept stale methods across dev hot reload (found during M2 testing) |
| Evidence = curated, verified, paraphrased notes (not scraped text) | No fabricated sources and no copyright problems; see docs/EVIDENCE.md |
| Embeddings: all-MiniLM-L6-v2 via transformers.js, pre-computed for chunks, loaded lazily for queries; lexical fallback | Works offline after the first model download; no API key needed |
| Retrieval store: **Supabase pgvector, dense mode** | The benchmark showed quality identical to Qdrant with less infrastructure, and hybrid lowered top-rank quality; see docs/RETRIEVAL_BENCHMARK.md |
| Recommendations are deterministic; the LLM explains them | Testable, explainable and safe. Engine `nextMove` is overridden by the engine's ranked primary. |
| Safety-first: a single consolidated "see a GP" action stays primary while results are flagged, until marked done | Results outside range should never be outranked by lifestyle tips |
| Dose filter excludes concentrations (`13 ug/L` is not a dose) | Earlier regex redacted lab values (found by the engine evaluation) |
| Biomarker definitions and system mappings are versioned code, not DB tables | Reference data that must be reviewed like code; avoids tables nothing writes to |
| New tables only where users or the system write data: `evidence_*`, `action_history`, `health_timeline_events` | The brief asks to avoid unnecessary tables |
| Profile update + timeline notes in one transaction | A failed note write previously left the goal changed but unlogged |
| Reviewer actions use `getSimulatedReviewer()` (role-checked synthetic reviewer) | M2 is simulated; M3.8 adds real role-restricted access |

## Open questions for the product owner

1. **Merge PR #1** (and later M2) to `main`. That applies the migrations to the Supabase project through the GitHub integration.
2. **Keys**: Gemini (key + model ID) and the OpenRouter LingSante slug, so the engine evaluation can run live.
3. **OCR provider**: Gemini document understanding or offline tesseract.js?
4. **Visual references**: the three palette references weren't in the repo; tokens use the brief's hex values.
5. **Apple Health `export.zip`** support?
6. NIH ODS and NICE block automated access. Should someone review those pages manually and add them?

## Known limitations

- The seed fallback is in-memory (lost on restart). Uploads are buffered in memory (≤50 MB).
- The first evidence query in a fresh process loads the MiniLM model (~6 s cold, ~4 ms per query afterwards).
- `drizzle-kit` brings in a dev-only `esbuild` advisory.
- The biomarker parser has only been validated on synthetic layouts.

## M3 decisions

| Decision | Why |
| --- | --- |
| WebGL detection runs after mount (`useState` + `useEffect`), not via `useSyncExternalStore` with a server snapshot | The external-store version didn't reliably re-check after hydration; the orb stayed on the CSS fallback |
| Orb shader includes `<colorspace_fragment>` and the Canvas uses `flat` | Without them the colours rendered muddy (linear output, tone mapping) |
| Evidence references are resolved on the server for client components | Stops the corpus and its 150 KB of embeddings being bundled into the browser |
| Number parsing distinguishes thousands from decimal commas | A real report showed `11,860` stored as 11.86 |
| The reviewer gate uses a signed cookie plus an access code (not Supabase Auth yet) | Restricts the simulated workspace now; real clinician identity is M4.1 |
| One shared PGlite per test file, reset between tests | Fixes the intermittent memory-exhaustion failures |

## M4 decisions

| Decision | Why |
| --- | --- |
| Clarity Score is computed **on read** from `loadSnapshot()`; no score table | Same inputs always give the same score, with no migration. The 7-day trend is recalculated and labelled as such, not presented as history. |
| Lab areas split by each biomarker's **primary** system | No result counts twice in the composite |
| Steps, HRV and resting HR are **shown, not scored** | There's no verified universal target in the evidence catalogue; inventing one would be false precision |
| Sleep uses the 7-hour adult guidance already in the catalogue (MedlinePlus, NHLBI) | The only wearable rule with a source Clarity already cites |
| Flagged results sit **beside** the score at the same visual weight | A good composite must never hide an out-of-range result |
| "Active days" instead of a streak | A rest day never resets anything; no gamification |
| The WhatsApp mock is a second skin on `/api/ai/respond` and the same thread | No second AI backend or conversation store |
| The doctor summary only rearranges existing data (snapshot, view-model, score `flagged`, plan, reviews) | No new interpretation or AI text in a document a clinician reads |
| Fail-closed member guard instead of half-built auth | Real sign-in is a larger change; until then a production database deployment can't leak the shared profile |
| Home composer is in flow until a conversation starts | It covered the score and flags on first view |

## M5 decisions

| Decision | Why |
| --- | --- |
| **No biological-age number** | Levine 2018 (Table 1) and Liu 2018 print different glucose and RDW coefficients and conversion constants, and the definitive Supplement 1 couldn't be retrieved. A guessed formula would be a fabricated result. Eligibility is fully implemented, so adding the verified equation later is a small change. |
| Lab change judged against a share of the lab's range width | Verified biological-variation data (needed for reference change values) isn't in the repo. The proxy is stated next to every result. |
| Correlations: fixed pairs, Spearman, seeded permutations, Bonferroni, ≥ 14 days | Few, pre-specified tests limit false discoveries; the output is deterministic and testable |
| Correlation text from fixed templates only, with a causal-wording test | Association must never read as causation |
| No new tables | Everything is computed on read from existing records |

## M6 decisions

| Decision | Why |
| --- | --- |
| The twin is computed on read and references record ids | No duplicate store; it can't drift from the canonical records |
| Every relationship has a ground and a basis; dangling links fail a test | The AI and the UI can't invent links |
| Wearables are whole-body signals, not tied to an organ | No documented organ mapping exists for steps, sleep or HRV |
| Scenarios have no projected numbers | A forecast would need a validated model (M7 research) |
| Food: hard filters, no numbers, cholesterol focus only | Allergies and choices must never be broken; nutrient values would be fabricated; no curated note links foods to energy |
| Lab results never change food ideas | No therapeutic diets from an isolated lab value; they add context and point to a professional |
| `meal_logs` table; preferences in `profiles.preferences` | Meal history is genuinely new user-written data; preferences fit the existing jsonb column, so no extra migration |

## M7 decisions

| Decision | Why |
| --- | --- |
| No risk percentage | QRISK3's terms forbid use in other software except through a licensed medical-device engine; SCORE2 and SCORE2-OP coefficients couldn't be verified; Clarity doesn't collect blood pressure, smoking or a diabetes diagnosis |
| An estimate needs eligibility **and** verified equations **and** a permitting licence | Eligibility alone isn't enough to run a clinical prediction |
| No organ age | The candidate model needs proteomics (about 4,979 proteins), not routine labs |
| Biological-age history shows "none" | No estimate was ever made; a recomputed or invented history would be fabricated |
| Scenario "size" is behaviour arithmetic only | e.g. 54 more minutes of sleep a night, or 60 walking minutes a week; never an outcome |
| Lab values are never converted to diagnoses for risk inputs | A raised HbA1c isn't "diabetes" |

## Local review decisions (2026-11-29)

| Decision | Why |
| --- | --- |
| One body page (Body = digital twin) and one preventive page (Preventive = risk and research) | No duplicated maps or sections; old URLs redirect |
| Mobile "More" sheet | Every page reachable on a phone |
| Synthetic wearables end yesterday (`SEED_ANCHOR_DATE` and `SEED_WEARABLE_DAYS` pin them in tests) | The demo shows current data; tests stay deterministic |

## Phase 1 decisions (2026-12-01)

- **Server-only auth.** All Supabase calls run on the server, and the session is in HTTP-only cookies. The browser never holds a token or the anon key.
- **Four auth modes** (demo, supabase, shared_profile, misconfigured), so the synthetic demo and the local single-user database keep working unchanged when Supabase isn't configured.
- **Profiles are created by the app, not a database trigger**, on first sign-in or callback (idempotent upsert on `auth_user_id`). This avoids touching the `auth` schema.
- **Onboarding is optional and skippable.** State is stored server-side in `preferences.onboarding`. A skipped user isn't sent back, and Profile shows "Finish setting up".
- **Real e2e auth tests run against an isolated Supabase stack** (`clarity-e2e`, ports 584xx, because Windows reserves 56390–56489) with its own mail catcher. They never touch the developer database that holds the real report.
- **Email links use PKCE** (`/auth/callback`), so they must be opened in the same browser that signed up. For cross-device links, switch the Supabase email templates to the token-hash form (`{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=…`). `/auth/confirm` already handles it.
- **Google OAuth is verified only up to the redirect to Supabase's authorize endpoint.** A full sign-in needs a real Google client ID and secret in the Supabase dashboard.
- Vercel and any production configuration are a later phase.
