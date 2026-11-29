-- M6: meal history is owner-only, like the other user-written tables (see *_harden_rls_helpers.sql).
alter table public.meal_logs enable row level security;
--> statement-breakpoint
create policy meal_logs_owner_all on public.meal_logs for all
  to authenticated
  using (profile_id = private.current_profile_id())
  with check (profile_id = private.current_profile_id());
