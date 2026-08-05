-- Firecrawl-first competitor discovery: expand unused public.competitors
-- and add discovery run audit logging.

alter table public.competitors
  add column if not exists workspace_id uuid references public.workspaces(id) on delete cascade,
  add column if not exists domain text,
  add column if not exists location_text text,
  add column if not exists discovery_query text,
  add column if not exists discovery_source text
    check (discovery_source is null or discovery_source in (
      'FIRECRAWL', 'AI_FALLBACK', 'CUSTOMER', 'ADMIN'
    )),
  add column if not exists firecrawl_result_position integer,
  add column if not exists competitor_type text
    check (competitor_type is null or competitor_type in (
      'DIRECT_LOCAL', 'DIRECT_ONLINE', 'REGIONAL', 'NATIONAL',
      'ASPIRATIONAL', 'INDIRECT', 'NOT_RELEVANT'
    )),
  add column if not exists relevance_score numeric,
  add column if not exists ai_reason text,
  add column if not exists confidence numeric,
  add column if not exists same_location boolean,
  add column if not exists same_customer boolean,
  add column if not exists same_product_or_service boolean,
  add column if not exists facebook_url text,
  add column if not exists instagram_url text,
  add column if not exists meta_page_id text,
  add column if not exists meta_library_url text,
  add column if not exists meta_ads_available boolean not null default false,
  add column if not exists creative_intelligence_eligible boolean not null default false,
  add column if not exists is_competitor boolean not null default true,
  add column if not exists status text not null default 'PROPOSED'
    check (status in ('PROPOSED', 'APPROVED', 'REJECTED', 'DISMISSED')),
  add column if not exists page_resolution_method text,
  add column if not exists last_checked_at timestamptz,
  add column if not exists short_description text,
  add column if not exists positioning text,
  add column if not exists offerings_json jsonb not null default '[]'::jsonb,
  add column if not exists raw_search_title text,
  add column if not exists raw_search_description text,
  add column if not exists raw_search_url text;

-- Backfill workspace_id from brands when missing.
update public.competitors c
set workspace_id = b.workspace_id
from public.brands b
where c.brand_id = b.id
  and c.workspace_id is null;

create unique index if not exists competitors_brand_domain_uidx
  on public.competitors (brand_id, domain)
  where domain is not null and length(trim(domain)) > 0;

create index if not exists competitors_brand_status_idx
  on public.competitors (brand_id, status);

create index if not exists competitors_workspace_idx
  on public.competitors (workspace_id);

create table if not exists public.competitor_discovery_runs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  scope text,
  queries jsonb not null default '[]'::jsonb,
  results_returned integer not null default 0,
  results_filtered integer not null default 0,
  filter_reasons jsonb not null default '{}'::jsonb,
  ranked_count integer not null default 0,
  saved_count integer not null default 0,
  firecrawl_credits numeric,
  model_cost numeric,
  status text not null default 'RUNNING'
    check (status in ('RUNNING', 'SUCCEEDED', 'FAILED', 'EMPTY')),
  error text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists competitor_discovery_runs_brand_idx
  on public.competitor_discovery_runs (brand_id, created_at desc);

alter table public.competitor_discovery_runs enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'competitor_discovery_runs'
      and policyname = 'competitor_discovery_runs_select_member'
  ) then
    create policy competitor_discovery_runs_select_member
      on public.competitor_discovery_runs for select
      using (public.is_workspace_member(workspace_id));
  end if;
end $$;
