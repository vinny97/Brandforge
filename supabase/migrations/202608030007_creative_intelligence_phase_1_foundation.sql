-- Phase 1 hardens the existing Creative Intelligence slice around an
-- observable, source-owned collection lifecycle. Existing refresh columns are
-- retained for backwards-compatible screens and jobs.

alter table public.creative_sources
  add column if not exists meta_page_id text,
  add column if not exists meta_page_name text,
  add column if not exists profile_image_url text,
  add column if not exists collection_enabled boolean not null default true,
  add column if not exists collection_frequency_days integer not null default 7
    check (collection_frequency_days between 1 and 90),
  add column if not exists collection_status text not null default 'IDLE'
    check (collection_status in ('IDLE','QUEUED','RUNNING','COMPLETE','FAILED')),
  add column if not exists last_collection_started_at timestamptz,
  add column if not exists last_collection_finished_at timestamptz,
  add column if not exists last_collection_error text,
  add column if not exists collection_task_id text,
  add column if not exists collection_run_id uuid,
  add column if not exists first_collection_found_no_ads boolean not null default false,
  add column if not exists no_ads_notification_sent_at timestamptz;

update public.creative_sources
set collection_status = case last_refresh_status
  when 'QUEUED' then 'QUEUED'
  when 'RUNNING' then 'RUNNING'
  when 'SUCCEEDED' then 'COMPLETE'
  when 'FAILED' then 'FAILED'
  else 'IDLE'
end
where collection_status = 'IDLE' and last_refresh_status is not null;

create index if not exists creative_sources_collection_due_idx
  on public.creative_sources (collection_enabled, is_active, last_collection_finished_at);

alter table public.discovered_creatives
  add column if not exists first_seen_at timestamptz,
  add column if not exists last_seen_at timestamptz,
  add column if not exists analysis_status text not null default 'PENDING'
    check (analysis_status in ('PENDING','RUNNING','COMPLETE','FAILED','SKIPPED')),
  add column if not exists analysis_error text;

update public.discovered_creatives
set first_seen_at = coalesce(first_seen_at, created_at),
    last_seen_at = coalesce(last_seen_at, updated_at, created_at)
where first_seen_at is null or last_seen_at is null;

alter table public.discovered_creatives
  alter column first_seen_at set default now(),
  alter column last_seen_at set default now(),
  alter column first_seen_at set not null,
  alter column last_seen_at set not null;

create table if not exists public.creative_collection_runs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  source_id uuid not null references public.creative_sources(id) on delete cascade,
  provider text not null default 'APIFY' check (provider in ('APIFY')),
  status text not null default 'QUEUED'
    check (status in ('QUEUED','RUNNING','COMPLETE','FAILED')),
  provider_run_id text,
  requested_by_user_id uuid references auth.users(id) on delete set null,
  ads_found integer not null default 0 check (ads_found >= 0),
  ads_created integer not null default 0 check (ads_created >= 0),
  provider_cost_usd numeric(10,4),
  error_message text,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists creative_collection_runs_source_idx
  on public.creative_collection_runs(source_id, created_at desc);
create index if not exists creative_collection_runs_workspace_idx
  on public.creative_collection_runs(workspace_id, created_at desc);

create or replace function public.creative_collection_run_tenant_check()
returns trigger language plpgsql set search_path = public as $$
begin
  if not exists (
    select 1 from public.creative_sources source
    where source.id = new.source_id
      and source.workspace_id = new.workspace_id
      and source.brand_id = new.brand_id
  ) then
    raise exception 'creative_collection_run_source_tenant_mismatch';
  end if;
  return new;
end;
$$;

drop trigger if exists creative_collection_runs_tenant_guard on public.creative_collection_runs;
create trigger creative_collection_runs_tenant_guard
before insert or update on public.creative_collection_runs
for each row execute function public.creative_collection_run_tenant_check();

alter table public.creative_collection_runs enable row level security;
create policy creative_collection_runs_member on public.creative_collection_runs
  for select using (public.is_workspace_member(workspace_id));
