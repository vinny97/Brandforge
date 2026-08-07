-- Firecrawl website monitoring (Phase 5): customer-site change tracking.
-- Monitors high-value pages only; proposed knowledge never overwrites CONFIRMED.

create table if not exists public.website_monitors (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  firecrawl_monitor_id text,
  status text not null default 'PENDING'
    check (status in ('PENDING', 'ACTIVE', 'PAUSED', 'FAILED', 'DISABLED')),
  homepage_url text not null,
  monitored_urls jsonb not null default '[]'::jsonb,
  schedule_text text not null default 'daily',
  goal text,
  webhook_secret text not null,
  estimated_credits_per_month numeric,
  last_check_at timestamptz,
  last_change_at timestamptz,
  last_error text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (brand_id)
);

create index if not exists website_monitors_workspace_idx
  on public.website_monitors (workspace_id, status);
create index if not exists website_monitors_firecrawl_idx
  on public.website_monitors (firecrawl_monitor_id)
  where firecrawl_monitor_id is not null;

create table if not exists public.website_monitor_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  monitor_id uuid not null references public.website_monitors(id) on delete cascade,
  event_type text not null,
  external_event_id text,
  firecrawl_monitor_id text,
  firecrawl_check_id text,
  page_url text,
  page_status text,
  is_meaningful boolean,
  raw_payload jsonb not null default '{}'::jsonb,
  dedupe_key text not null,
  processing_status text not null default 'RECEIVED'
    check (processing_status in (
      'RECEIVED', 'PROCESSED', 'IGNORED', 'FAILED', 'DUPLICATE'
    )),
  processing_error text,
  processed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (dedupe_key)
);

create index if not exists website_monitor_events_brand_idx
  on public.website_monitor_events (brand_id, created_at desc);
create index if not exists website_monitor_events_monitor_idx
  on public.website_monitor_events (monitor_id, created_at desc);

create table if not exists public.website_change_proposals (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  monitor_id uuid references public.website_monitors(id) on delete set null,
  event_id uuid references public.website_monitor_events(id) on delete set null,
  change_type text not null,
  field_type text not null,
  title text not null,
  summary text,
  old_value jsonb,
  new_value jsonb,
  source_url text,
  confidence numeric(4,3) not null default 0.5
    check (confidence between 0 and 1),
  status text not null default 'PROPOSED'
    check (status in (
      'PROPOSED', 'AUTO_APPLIED', 'CONFIRMED', 'REJECTED', 'SUPERSEDED', 'STALE'
    )),
  opportunity_created boolean not null default false,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by_user_id uuid references auth.users(id) on delete set null
);

create index if not exists website_change_proposals_brand_status_idx
  on public.website_change_proposals (brand_id, status, created_at desc);

do $$ begin
  create trigger website_monitors_set_updated_at
    before update on public.website_monitors
    for each row execute function public.set_updated_at();
exception when others then null;
end $$;

alter table public.website_monitors enable row level security;
alter table public.website_monitor_events enable row level security;
alter table public.website_change_proposals enable row level security;

do $$ declare table_name text; begin
  foreach table_name in array array[
    'website_monitors',
    'website_monitor_events',
    'website_change_proposals'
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

comment on table public.website_monitors is
  'Firecrawl /monitor registrations for customer first-party website pages.';
comment on table public.website_monitor_events is
  'Raw Firecrawl monitor webhooks; deduped before knowledge proposals.';
comment on table public.website_change_proposals is
  'Proposed Brand Knowledge updates from website changes — never auto-overwrite CONFIRMED facts.';
