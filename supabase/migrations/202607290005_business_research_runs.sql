create type public.business_research_provider as enum ('EXISTING_CRAWLER', 'FIRECRAWL');
create type public.business_research_scan_type as enum ('FAST_SCAN', 'DEEP_SCAN');
create type public.business_research_run_status as enum ('QUEUED', 'RUNNING', 'COMPLETED', 'FAILED');
create type public.business_source_status as enum ('DISCOVERED', 'CONFIRMED', 'REJECTED', 'MANUALLY_ADDED', 'CONNECTED');

create table public.business_research_runs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  provider public.business_research_provider not null,
  scan_type public.business_research_scan_type not null,
  status public.business_research_run_status not null default 'QUEUED',
  idempotency_key text not null unique,
  requested_url text not null,
  canonical_url text,
  requested_page_urls jsonb not null default '[]'::jsonb,
  pages_requested integer not null default 0 check (pages_requested >= 0),
  pages_processed integer not null default 0 check (pages_processed >= 0),
  provider_cost numeric,
  provider_credit_usage numeric,
  result_summary jsonb not null default '{}'::jsonb,
  failure_code text,
  warning_codes text[] not null default '{}',
  created_by_user_id uuid references auth.users(id) on delete set null,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index business_research_runs_brand_recent_idx
  on public.business_research_runs(brand_id, scan_type, created_at desc);
create trigger business_research_runs_set_updated_at
  before update on public.business_research_runs
  for each row execute function public.set_updated_at();

create table public.business_source_records (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  source_type text not null check (source_type in ('WEBSITE', 'PUBLIC_SOCIAL', 'GOOGLE_BUSINESS_PROFILE', 'CONNECTED_OFFICIAL_API', 'CUSTOMER_CONFIRMED')),
  source_url text not null,
  platform text,
  status public.business_source_status not null default 'DISCOVERED',
  discovered_by_run_id uuid references public.business_research_runs(id) on delete set null,
  confirmed_by_user_id uuid references auth.users(id) on delete set null,
  confirmed_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(brand_id, source_url)
);
create index business_source_records_brand_status_idx
  on public.business_source_records(brand_id, status, created_at desc);
create trigger business_source_records_set_updated_at
  before update on public.business_source_records
  for each row execute function public.set_updated_at();

create table public.business_research_assets (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  research_run_id uuid not null references public.business_research_runs(id) on delete cascade,
  candidate_url text not null,
  source_url text not null,
  candidate_type text not null check (candidate_type in ('LOGO', 'IMAGE', 'FAVICON', 'SCREENSHOT')),
  confidence text not null check (confidence in ('HIGH', 'MEDIUM', 'LOW')),
  approval_status text not null default 'PENDING' check (approval_status in ('PENDING', 'APPROVED', 'REJECTED')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique(research_run_id, candidate_url, candidate_type)
);
create index business_research_assets_brand_pending_idx
  on public.business_research_assets(brand_id, approval_status, created_at desc);

alter type public.generation_job_type add value if not exists 'BUSINESS_FAST_SCAN';
alter type public.generation_job_type add value if not exists 'BUSINESS_DEEP_SCAN';

alter table public.business_research_runs enable row level security;
alter table public.business_source_records enable row level security;
alter table public.business_research_assets enable row level security;
do $$ declare table_name text; begin
  foreach table_name in array array['business_research_runs','business_source_records','business_research_assets'] loop
    execute format('create policy %I_select_member on public.%I for select using (public.is_workspace_member(workspace_id))', table_name, table_name);
    execute format('create policy %I_write_editor on public.%I for all using (public.has_workspace_role(workspace_id, array[''OWNER'',''ADMIN'',''EDITOR'']::public.workspace_role[])) with check (public.has_workspace_role(workspace_id, array[''OWNER'',''ADMIN'',''EDITOR'']::public.workspace_role[]))', table_name, table_name);
  end loop;
end $$;
