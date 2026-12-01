-- Phase 1 (real-user authentication): close two privilege gaps that matter once members can sign in
-- and the Supabase Data API is reachable with a user JWT. No tables or data change.

-- 1. A member could update EVERY column of their own profile row (profiles_self_update), including
--    `role` — setting role = 'reviewer' would satisfy private.is_reviewer() and expose every profile's
--    supplement suggestions. Limit member updates to their own descriptive fields.
revoke update on table public.profiles from anon, authenticated;
--> statement-breakpoint
grant update (display_name, birth_year, sex_at_birth, goals, routine, preferences, updated_at) on table public.profiles to authenticated;
--> statement-breakpoint
-- Profiles are created by the server on first sign-in, never directly by clients.
revoke insert on table public.profiles from anon, authenticated;
--> statement-breakpoint

-- 2. A member could insert a supplement suggestion that was already "approved" with a reviewer dose.
--    Members may only create pending suggestions with no review fields; only reviewers can review.
alter policy supplement_suggestions_owner_insert on public.supplement_suggestions
  to authenticated
  with check (
    profile_id = private.current_profile_id()
    and status = 'pending'
    and reviewer_dose is null
    and reviewer_note is null
    and reviewer_profile_id is null
    and reviewed_at is null
  );
