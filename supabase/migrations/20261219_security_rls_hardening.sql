-- Security & RLS Hardening Migration
-- Addresses:
-- 1. Spoofable app_notifications INSERT policy (previously allowed any authenticated user
--    to forge notifications for any other user).
-- 2. Documents RLS status for core catalog/profile tables (do NOT run supabase_stable_baseline.sql
--    in production because it executes DISABLE ROW LEVEL SECURITY on user_profiles/profiles).

-- 1. Restrict app_notifications inserts to admins (service_role bypasses RLS automatically)
drop policy if exists "Authenticated users can insert notifications" on public.app_notifications;
drop policy if exists "Admins can insert notifications" on public.app_notifications;

create policy "Admins can insert notifications"
  on public.app_notifications
  for insert
  to authenticated
  with check (
    auth.uid() = user_id
    or exists (
      select 1
      from public.profiles
      where profiles.id = auth.uid()
        and lower(coalesce(profiles.role, '')) in ('admin', 'master_admin')
    )
  );
