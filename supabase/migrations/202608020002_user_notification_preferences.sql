-- Per-user, per-workspace delivery preferences. Existing notification records remain unchanged.
create table if not exists public.user_notification_preferences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  notification_type text not null check (notification_type in (
    'PUBLISHING_FAILURES', 'APPROVAL_REQUESTS', 'SOCIAL_ACCOUNT_DISCONNECTED',
    'AUTOPILOT_PAUSED', 'CAMPAIGN_COMPLETED', 'CREDITS_RUNNING_LOW',
    'WEEKLY_PERFORMANCE_SUMMARY', 'NEW_CONTENT_OPPORTUNITIES', 'PRODUCT_UPDATES'
  )),
  email_enabled boolean not null default true,
  in_app_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, workspace_id, notification_type)
);

alter table public.user_notification_preferences enable row level security;

create policy user_notification_preferences_select_own
  on public.user_notification_preferences for select
  using (user_id = auth.uid());

create policy user_notification_preferences_insert_own
  on public.user_notification_preferences for insert
  with check (user_id = auth.uid() and public.is_workspace_member(workspace_id));

create policy user_notification_preferences_update_own
  on public.user_notification_preferences for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.is_workspace_member(workspace_id));

create trigger user_notification_preferences_set_updated_at
before update on public.user_notification_preferences
for each row execute function public.set_updated_at();

-- Rollback: drop trigger user_notification_preferences_set_updated_at on
-- public.user_notification_preferences; drop table public.user_notification_preferences;
