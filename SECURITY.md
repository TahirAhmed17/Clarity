# Security & health-data safety

## Health safety rules (enforced in code)

| Rule | Where |
| --- | --- |
| Never diagnose | System prompt + `ai/safety.ts` replaces diagnostic sentences |
| Never set a supplement dose | Prompt + safety strips dose patterns. The schema has no AI-writable dose field. `reviewer_dose` is set by reviewers only. |
| Never fabricate sources | Safety drops evidence IDs not in the supplied context. The catalogue `source_url` stays null until curated sources exist (M2). |
| Missing data ≠ normal | `rangeStatus = no_range / not_numeric`, neutral UI, `missing[]` in AI context, added limitations |
| Lab range ≠ diagnostic threshold | Comparisons use only the lab-supplied range and are worded "above/below the lab's range" |
| Flag for professional attention | Deterministic flag from out-of-range results or severe symptoms. AI can raise it, never lower it. |
| Mandatory disclaimer | Attached by the safety layer to every AI response; shown on health screens |
| Simulated approvals visible | `is_simulated_review` defaults true; "SIMULATED" badge on `/doctor` |
| Synthetic data only in demo | `is_synthetic` / `is_sample` flags; "Synthetic demo data" badge in the app header |

## Application security

- **Secrets**: only from environment variables (`.env.local`, git-ignored). The env validator reports variable names, never values.
- **Uploads**: extension + size + magic-byte/content sniffing; declared MIME is a hint only. Filenames are sanitised. Duplicates are detected by SHA-256. Raw file bytes are **not stored** in M1, only extracted records and metadata.
- **XML**: strict sax streaming parser, no DTD/external entity resolution, root-element check.
- **PDF**: parsed by pdf.js (via unpdf) from a copied buffer. Unreadable or encrypted files fail closed with a generic message.
- **Logging**: `server/log.ts` emits only allow-listed metadata keys (counts, durations, codes) and never health values, text, filenames or keys.
- **Errors**: API responses use safe codes and messages. Stack traces are never returned.
- **Profile isolation**: RLS policies (`supabase/migrations/*_rls_policies.sql`, tested on Postgres as the `authenticated` role) plus profile-scoped repository methods.
- **Deletion and correction pathway**: `GET /api/profile/data` exports everything. `DELETE /api/profile/data` (requires `{"confirm":"DELETE"}`) removes all health records. Per-value correction comes in M3.7.
- **AI providers**: the context sent excludes names, IDs and filenames. Gemini and OpenRouter calls are made only when explicitly configured.

## Known gaps (tracked)

- ~~No authentication yet (M1)~~: member accounts arrived in Phase 1 (Supabase Auth). See *Phase 1: accounts* below.
- ~~The `/doctor` route is not role-restricted yet~~: done in M3.8.
- No app-level rate limiting on `/api/ai/respond` or the upload routes (needed before deployment). Auth routes rely on Supabase Auth's own rate limits (a 429 is shown as "Too many attempts").
- `drizzle-kit` dev dependency carries a moderate `esbuild` dev-server advisory (not part of the runtime bundle).

## M2 additions

- **Evidence**: only verified sources; the AI can cite only chunk IDs supplied in that request (enforced by the safety layer and by tests); blocked sources are recorded and never cited.
- **Dose safety**: the AI never writes `reviewer_dose`; approval requires a reviewer-entered dose (zod). The dose filter distinguishes concentrations from doses (regression-tested).
- **Safety-first recommendations**: flagged results always produce a primary "see a GP" action until the user marks it done.
- **Simulated reviewer**: `/doctor` and `POST /api/doctor/suggestions/[id]` act as a role-checked synthetic reviewer and are labelled SIMULATED everywhere. Real authentication and role restriction come in M3.8 / before deploy.
- **New routes** validate input with zod and return safe errors; the mock booking makes no external calls.
- **RLS** covers every new table and was verified on the real Supabase Postgres image.
- **Supabase security advisor (2026-11-27)**: after M1 reached production, the advisor flagged the RLS helper functions (`SECURITY DEFINER` in the exposed `public` schema) as callable through `/rest/v1/rpc` by `anon` and `authenticated`. Migration `*_harden_rls_helpers.sql` moves them to a non-exposed `private` schema, executable only by `authenticated`, and scopes the user-data policies `to authenticated`. Verified on Supabase PG17: the owner sees only their own rows; `anon` gets empty results (no error) and can't execute the helpers. The remaining advisor finding, `public.rls_auto_enable()`, is a Supabase-managed function, not part of this repo.

## M3 additions

- **Reviewer workspace is now restricted.**
  - `/doctor` and `/api/doctor/*` require a signed, HttpOnly, SameSite=Lax session cookie (HMAC-SHA256, 8 h). It's issued only after a timing-safe comparison against `REVIEWER_ACCESS_CODE` (min 8 chars). There's no default code: unset means closed.
  - Sign-in is rate-limited (5 per minute per IP, in-memory).
  - `SESSION_SECRET` (≥ 32 chars) is required in production; development uses a random per-process secret.
  - `proxy.ts` is only the optimistic first check. The page and the review API re-verify the session **and** the profile's `reviewer` role.
  - Sign-in redirects only to same-site `/doctor…` paths, so there's no open redirect.
- **Corrections keep provenance:** a corrected value becomes `user_provided`, with the original extracted reading stored in `biomarkers.correction`.
- **Per-file deletion** removes the document and every record derived from it, in one transaction.
- **Display preferences** live only in the browser (localStorage, guarded) and contain no health data.
- **Remaining gap:** member authentication is still the synthetic demo profile (M4.1, Supabase Auth). The shared reviewer code is a demo mechanism, not clinician identity.

## M4 access-control review (2026-11-29)

Verified against the code, not earlier documents.

| Area | Finding |
| --- | --- |
| Member identity | **No member sign-in.** `getCurrentProfileId()` returns the synthetic demo profile for every request. It's the only place member routes and pages get a profile id (all 14 member API routes and every `/app` page use it). |
| Database access | The server connects with `DATABASE_URL` as the owner role, so **RLS doesn't apply to server queries**. Isolation relies on the profile-scoped repository: every user-scoped method takes `profileId`, and writes by id (correct a value, delete a file, update a plan step) also filter by `profile_id`. |
| RLS | All 15 tables have RLS enabled. The policies are tested on Postgres as the `authenticated` role (`tests/data.test.ts`): users see only their own rows, can't write into another profile, and anonymous users see nothing. This is protection in depth, for future direct client access. |
| Reviewer | `/doctor` and `/api/doctor/*` require the signed session **and** the `reviewer` role. The reviewer can only list suggestions submitted for review (with the profile's display name and the rationale) and act on them by id. There's no reviewer access to biomarkers, documents or messages. |
| Privileged credentials | No service-role key is used anywhere. The only `NEXT_PUBLIC_` variable is the brand endorsement switch. |
| Uploads | Unchanged and verified: size limits, magic bytes, XML root check, duplicate hash per profile, sanitised filenames. |
| New M4 pages | `/app/whatsapp` and `/app/doctor-summary` load data only through `loadPageData()`, so they're profile-scoped. A unit test checks that another profile's records never appear in the summary. |
| Demo reset | Always allowed in seed mode. In database mode, only with `DEMO_RESET_ALLOWED=true`. |

**Change in M4: fail-closed guard** (`src/server/auth/member-access.ts`).
- **What it does:** when `NODE_ENV=production` and `DATA_MODE` isn't `seed`, member routes return **503 `member_access_not_configured`** and `/app` pages show a safe error. Identity is resolved before any data access.
- **When it doesn't apply:** seed mode and local development are unaffected.
- **Deliberate opt-in:** `ALLOW_SHARED_DEMO_PROFILE=true` (set automatically by `npm run demo -- --database`).
- **How it was verified:** with unit tests, and on a production build with `DATA_MODE=auto` falling back to seed. The real local database was never contacted.

**Still a blocker for real users or any public deployment:** member authentication (Supabase Auth mapping `auth.uid()` → `profiles.auth_user_id`), plus rate limiting. Clarity is **not production-ready** for real health data.

## M6 additions

- `meal_logs` has RLS enabled, with an owner-only policy for `authenticated`. Tested on Postgres: the owner sees only their own meals and can't write to another profile.
- `/api/food/*` validates input with zod, resolves the profile through `getCurrentProfileId()` (so the M4.4 guard applies), refuses future dates and unknown meal ids, and stores no nutrition data.
- Food preferences and meal history are included in the data export and removed by *Delete my health data*.
- Dietary exclusions are hard filters; the UI says Clarity can't check product labels.

## Telegram, voice and photos (2026-12-13)

- The Telegram bot starts only in demo mode. Outside it, the bot stays off even with a token set.
- Each chat has its own in-memory synthetic store. Linking a phone to the screen needs a random, single-use code that expires after ten minutes.
- The token never appears in logs or errors. Limits apply per chat (30 AI requests an hour) and per server (1,000 a day).
- Photos are checked by content, not name, and nothing from a photo is saved until the person confirms it. Text inside a photo, recording or message is treated as data.
- Photos, scans, voice and other languages are sent to Google Gemini, and only when `AI_ENGINE=gemini`. The page says so.
- The website's AI, voice and photo routes allow 20 requests a minute per visitor and 120 per server. Counts are in memory, so they suit one always-on server.

## Phase 1: accounts (Supabase Auth, 2026-12-01)

| Area | How it works |
| --- | --- |
| Modes (`server/auth/mode.ts`) | `demo` (seed data, no accounts) · `supabase` (`SUPABASE_URL` + `SUPABASE_ANON_KEY` set: real accounts) · `shared_profile` (a development database without accounts; the legacy single-user mode) · `misconfigured` (a production database without accounts: member data is refused with 503). |
| Sessions | `@supabase/ssr` on the **server only**. Every auth call (sign-in, sign-up, code exchange, OTP verify, password update) runs in a route handler, and the session lives in HTTP-only, `SameSite=Lax` cookies (`Secure` in production). PKCE flow. No auth token or key reaches page JavaScript, and the variables have no `NEXT_PUBLIC_` prefix. No service-role key is used anywhere. |
| Identity check | `getUser()` (validated by the Auth server), never `getSession()` alone. Resolved once per request (`server/auth/identity.ts`). The proxy refreshes the session and blocks signed-out requests before any page or API runs: pages redirect to `/sign-in?next=…`, APIs return 401. |
| Profile mapping | One profile per auth user through the existing unique `profiles.auth_user_id`: `INSERT … ON CONFLICT DO NOTHING`, then select. Safe under concurrent first requests (tested). New profiles are `role=member`, `is_synthetic=false`, and start empty. They never see demo data. |
| Wrong backing store | A signed-in user on a server whose data isn't the database gets 503, never the seed data. |
| Redirects | `next` is accepted only for `/app`, `/app/*`, `/onboarding` and `/reset-password`. Protocol-relative URLs, backslashes, CR/LF and absolute URLs are rejected (unit and e2e tested). Email and OAuth links are built from `APP_URL`, never from the request's `Host`. |
| Enumeration | Sign-in failures give one generic message. Sign-up and forgot-password give the same answer whether or not the email has an account. |
| Errors and logs | Users see short codes mapped to friendly text, never provider error text. Logs record only the event and an error code, never email addresses, tokens or passwords. |
| Google | Starts on the server (`/api/auth/google`), and the code verifier is kept in an HTTP-only cookie. Clarity never stores Google tokens. The button is hidden unless `GOOGLE_AUTH_ENABLED=true`. |
| Demo reset | Disabled (403) whenever accounts are on. |
| Sign-out | POST only (a form, not a link), local scope, then a 303 redirect to `/sign-in`. |

**RLS hardening** (migration `20261201033313_auth_hardening.sql`). The server still connects as the owner role, so RLS protects direct Data API access with a user's own token.
- `profiles`: `authenticated` may update only `display_name`, `birth_year`, `sex_at_birth`, `goals`, `routine`, `preferences` and `updated_at`, never `role`, `auth_user_id` or `is_synthetic` (no self-promotion to reviewer). Direct profile inserts are revoked: profiles are created by the server.
- `supplement_suggestions`: a user's insert must be `pending`, with every reviewer field empty (no self-approval).
- Tested on PGlite as `authenticated` and `anon` across 11 tables (`tests/auth.phase1.test.ts`). The test fails if the `revoke` is removed.

**Not yet:** app-level rate limiting; MFA; account deletion (the health-data delete exists, the auth user remains); a reviewer role from a profile claim (the reviewer workspace still uses its access code).
