# Clarity

**Know your numbers. Know your next move.**

Clarity is a personal health intelligence companion. It turns blood reports, wearable data, symptoms and goals into understandable insights and one clear next step. Tafasa branding is configurable (`NEXT_PUBLIC_BRAND_ENDORSEMENT`).

> General wellness information, not medical advice. See a healthcare professional for anything flagged.
> All demo data in this repository is **synthetic**. No real person's health data is included.

## Status

- **M1 Foundation** ✅ ([PR #1](https://github.com/TahirAhmed17/Clarity/pull/1))
- **M2 Health intelligence** ✅: curated evidence, pgvector retrieval, biomarker validation, organ systems, recommendations, supplements (simulated review), events, timeline
- **M3 Premium experience** ✅: 3D signature orb, conversational home, biomarker cards and charts, 3D body map, corrections and per-file deletion, restricted reviewer workspace, editorial landing page
- **M4–M7** ✅: Clarity Score, preventive intelligence, digital twin and food, risk and research
- **Phase 1 Accounts** (in review): Supabase sign-up, sign-in, email verification, password reset, Google via Supabase, onboarding, protected routes. See [Accounts](#accounts-phase-1)

See [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md), [TESTING.md](TESTING.md) (actual results) and [CONTEXT.md](CONTEXT.md).

## Quick start (fully offline)

Requires Node.js ≥ 22.

```bash
npm install
npm run dev            # http://localhost:3000
```

With no environment variables set, Clarity uses the bundled synthetic seed data and the offline mock AI engine. The header shows which data source and AI engine are active.

Demo flow:

1. Open `/app/upload` and upload `samples/synthetic-blood-report.pdf`, then `samples/synthetic-apple-health-export.xml`.
2. Open `/app/insights` to see extracted results compared with the lab's own ranges, plus 7-day wearable averages.
3. On `/app`, ask "Give me an overview of my results".
4. Try the bad files in `samples/invalid/` to see the error handling.
5. Reviewer workspace: set `REVIEWER_ACCESS_CODE` (and `SESSION_SECRET` in production) in `.env.local`, then open `/doctor`. It is simulated and labelled as such.

To test with synthetic data only, even when a database is configured: `DATA_MODE=seed npm run dev`.

**Presenting a demo:** `npm run demo` (or `npm run demo -- --rebuild` after pulling) builds if needed, starts a production server on http://localhost:3200 with synthetic data only, warms up the embedding model and AI engine, and pre-renders every page. Between run-throughs use **Profile → Reset demo**. The full walkthrough, fallbacks and likely questions are in [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md).

## M4 features

- **Clarity Score** on Home: an experimental, deterministic 0–100 overview with an area breakdown, coverage, an honest 7-day trend, and *Why this score?*. Out-of-range results are always listed beside it. See [docs/clarity-score-methodology.md](docs/clarity-score-methodology.md).
- **Chat (mock)** at `/app/whatsapp`: the companion in a WhatsApp-style skin. It's not connected to WhatsApp.
- **Doctor-ready summary** at `/app/doctor-summary` (from Plan): one printable A4 page.
- **Member access guard:** there's no member sign-in yet, so a production server that isn't in seed mode refuses member data unless `ALLOW_SHARED_DEMO_PROFILE=true`. See SECURITY.md.

## M5 features

- **Preventive insights** at `/app/preventive`: what changed (judged against stated yardsticks), patterns in your own daily data (association only), the biological-age eligibility (no number is shown; see [docs/biological-age-methodology.md](docs/biological-age-methodology.md)), and the missing information worth adding.
- **Body**: completeness per system, and each result's history and change classification.

## M6 features

- **Digital twin** on the Body page (`/app/body`; `/app/twin` redirects there): one connected map of your records (3D or 2D), where every link shows its basis, plus "what if" scenarios that never predict numbers.
- **Food** at `/app/food`: meal ideas that respect your dietary pattern and exclusions, with sources; a 3-day plan, a shopping list and meal history. No calorie counting.

## M7 features

- **Risk and research** on the Preventive page (`/app/preventive`; `/app/risk` redirects there): which validated risk tools exist, what they'd need, and why Clarity doesn't calculate them (eligibility, unverified equations, licence), with the risk factors it can see instead. Organ age is explained as not available. Scenarios on the twin are now adjustable, with uncertainty and the records used.

## Voice, photos, languages and Telegram

- **Telegram companion:** a real bot with questions, voice notes, report photos, a doctor PDF and daily reminders. `/app/telegram` shows the QR codes.
- **Photo and scan reading:** Gemini copies out the rows, rules read them, and you check them before anything is saved.
- **Voice and languages:** speak, or type in English, Hindi, Tamil and others. Safety rules run before any AI, whatever the language.
- **Emergency rule:** possible emergencies get a fixed message with the number to call.

Setup, safety order, limits and measurements: [docs/VOICE_PHOTO_TELEGRAM.md](docs/VOICE_PHOTO_TELEGRAM.md). Photo, voice and other languages need `AI_ENGINE=gemini`.

## Using Supabase

```bash
cp .env.example .env.local      # set DATABASE_URL
npm run db:migrate              # applies supabase/migrations
npm run db:seed                 # idempotent synthetic seed
```

Migrations (including Row Level Security) live in `supabase/migrations/`, which the Supabase GitHub integration applies; `npm run db:migrate` applies the same files manually. **After pulling new code, run `npm run db:migrate`.** If your local database is missing a migration, the app header shows "Database needs updating" and `/api/health` lists the pending versions. If the database is unreachable and `DATA_MODE=auto`, the app falls back to seed data and says so.

## Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` / `build` / `start` | Next.js |
| `npm run demo` | One-command demo: build, start on :3200 in seed mode, warm up, pre-render (`--port`, `--rebuild`, `--database`) |
| `npm run check` | typecheck + lint + tests |
| `npm test` | Vitest suite (includes migrations on in-process Postgres via PGlite) |
| `npm run test:e2e` | Build, then run the Playwright walkthrough of the demo script (seed mode, mock AI, port 3300) |
| `npm run e2e` | The Playwright walkthrough against the existing build |
| `npm run db:verify` | Apply migrations + seed to PGlite and print table counts (no credentials needed) |
| `npm run db:generate` | Generate a migration after editing `src/server/db/schema.ts` |
| `npm run db:migrate` / `db:seed` | Apply migrations / seed to `DATABASE_URL` |
| `npm run evidence:embed` | Re-embed the evidence catalogue after editing it |
| `npm run bench:retrieval` | pgvector vs Qdrant benchmark (local Supabase + Qdrant) |
| `npm run eval:engines` | Evaluate AI engines on identical synthetic cases |
| `npm run samples:generate` | Regenerate the synthetic PDF, Apple Health XML and invalid fixtures |

## Continuous integration

Every push to `main` and every pull request runs [.github/workflows/ci.yml](.github/workflows/ci.yml): typecheck, lint, the Vitest suite, a production build, and the Playwright walkthrough. CI uses synthetic seed data and the offline mock engine, so it needs no secrets. If the walkthrough fails, the Playwright report and traces are attached to the run.

## Documentation

- [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md) — how to present the demo
- [CONTEXT.md](CONTEXT.md) — project brain: decisions, constraints, current state
- [ARCHITECTURE.md](ARCHITECTURE.md) — structure, service boundaries, flows
- [DATA_MODEL.md](DATA_MODEL.md) — schema and rationale
- [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) — tokens and components
- [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) — milestones and checklist
- [TESTING.md](TESTING.md) — how to test and recorded results
- [SECURITY.md](SECURITY.md) — health-data safety and security controls
- [docs/VOICE_PHOTO_TELEGRAM.md](docs/VOICE_PHOTO_TELEGRAM.md) — voice, photo, language and Telegram features
- [docs/EVIDENCE.md](docs/EVIDENCE.md) — curated evidence sources
- [docs/RETRIEVAL_BENCHMARK.md](docs/RETRIEVAL_BENCHMARK.md) — pgvector vs Qdrant

## Accounts (Phase 1)

With `SUPABASE_URL` and `SUPABASE_ANON_KEY` set (and `DATA_MODE` using the database), Clarity requires sign-in and gives each account its own empty profile. Without them, it keeps running as before: the synthetic demo in seed mode, or the local single-user mode on a development database.

Supabase dashboard settings for a real project:
1. **Authentication → URL Configuration:** Site URL = `APP_URL`; Redirect URLs include `APP_URL/auth/callback` and `APP_URL/auth/confirm`.
2. **Authentication → Providers → Email:** keep *Confirm email* on.
3. **Google (optional):** create an OAuth client in Google Cloud Console (authorised redirect URI: `https://<project-ref>.supabase.co/auth/v1/callback`), enter its client ID and secret under *Providers → Google*, then set `GOOGLE_AUTH_ENABLED=true`.
4. **Optional, for opening email links on another device:** change the confirm-signup and reset-password templates to `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=signup` (or `type=recovery`).
5. Apply the migrations (`npm run db:migrate`) so the RLS hardening in `20261201033313_auth_hardening.sql` is in place.

Test accounts end to end locally with `npm run e2e:auth:stack` and `npm run test:e2e:auth` (see TESTING.md).
