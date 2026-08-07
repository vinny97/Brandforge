-- Phase 6: Firecrawl web-scale search monitors for external opportunities.
-- EXTERNAL source scope only — never becomes first-party customer claims.

create table if not exists public.external_search_monitors (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  firecrawl_monitor_id text,
  status text not null default 'PENDING'
    check (status in ('PENDING', 'ACTIVE', 'PAUSED', 'FAILED', 'DISABLED')),
  queries jsonb not null default '[]'::jsonb,
  goal text not null,
  schedule_text text not null default 'daily',
  search_window text not null default '24h',
  max_results integer not null default 8 check (max_results between 1 and 20),
  webhook_secret text not null,
  estimated_credits_per_month numeric,
  last_check_at timestamptz,
  last_alert_at timestamptz,
  last_error text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (brand_id)
);

create index if not exists external_search_monitors_workspace_idx
  on public.external_search_monitors (workspace_id, status);
create index if not exists external_search_monitors_firecrawl_idx
  on public.external_search_monitors (firecrawl_monitor_id)
  where firecrawl_monitor_id is not null;

create table if not exists public.external_search_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  monitor_id uuid not null references public.external_search_monitors(id) on delete cascade,
  event_type text not null,
  external_event_id text,
  result_url text,
  result_title text,
  result_status text,
  is_meaningful boolean,
  relevance_score numeric(5,2),
  raw_payload jsonb not null default '{}'::jsonb,
  dedupe_key text not null,
  processing_status text not null default 'RECEIVED'
    check (processing_status in (
      'RECEIVED', 'PROCESSED', 'IGNORED', 'FAILED', 'DUPLICATE'
    )),
  opportunity_id uuid references public.opportunities(id) on delete set null,
  processing_error text,
  processed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (dedupe_key)
);

create index if not exists external_search_events_brand_idx
  on public.external_search_events (brand_id, created_at desc);

do $$ begin
  create trigger external_search_monitors_set_updated_at
    before update on public.external_search_monitors
    for each row execute function public.set_updated_at();
exception when others then null;
end $$;

alter table public.external_search_monitors enable row level security;
alter table public.external_search_events enable row level security;

do $$ declare table_name text; begin
  foreach table_name in array array[
    'external_search_monitors',
    'external_search_events'
  ] loop
    execute format(
      'create policy %I_select_member on public.%I for select using (public.is_workspace_member(workspace_id))',
      table_name, table_name
    );
    execute format(
      'create policy %I_write_editor on public.%I for all using (public.has_workspace_role(workspace_id, array[''OWNER'',''ADMIN'',''EDITOR'']::public.workspace_role[])) with check (public.has_workspace_role(workspace_id, array[''OWNER'',''ADMIN'',''EDITOR'']::public.workspace_role[]))',
      table_name, table_name
    );
  end loop;
exception when duplicate_object then null;
end $$;

comment on table public.external_search_monitors is
  'Firecrawl web-scale search monitors for external market/opportunity signals.';
comment on table public.external_search_events is
  'EXTERNAL search alerts — scored for Opportunity Engine, never customer claims.';
