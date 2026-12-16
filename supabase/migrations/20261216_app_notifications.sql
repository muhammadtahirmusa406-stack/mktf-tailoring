-- Real-time notifications table with distinct sound presets ('standard' vs 'celebration')
create table if not exists public.app_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  event_type text not null default 'order_update' check (
    event_type in ('order_update', 'negotiation_reply', 'negotiation_accepted', 'handover_ready', 'system_alert')
  ),
  sound_preset text not null default 'standard' check (sound_preset in ('standard', 'celebration')),
  title text not null,
  body text not null,
  action_url text,
  metadata jsonb not null default '{}'::jsonb,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_app_notifications_user_created
  on public.app_notifications(user_id, created_at desc);

alter table public.app_notifications enable row level security;

create policy "Users can view own notifications"
  on public.app_notifications for select
  using (auth.uid() = user_id);

create policy "Users can update own notifications"
  on public.app_notifications for update
  using (auth.uid() = user_id);

-- Allow authenticated server actions to insert notifications for recipients
create policy "Authenticated users can insert notifications"
  on public.app_notifications for insert
  with check (auth.role() = 'authenticated');

-- Enable Supabase Realtime on app_notifications
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'app_notifications'
  ) then
    alter publication supabase_realtime add table public.app_notifications;
  end if;
end $$;

-- Also ensure public.orders broadcasts Realtime updates for frictionless (guest) /track listeners
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'orders'
  ) then
    alter publication supabase_realtime add table public.orders;
  end if;
end $$;
