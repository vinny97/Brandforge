-- Phase 4: deterministic Opportunity Engine.

create type public.opportunity_category as enum (
  'SPORTS', 'WEATHER', 'SEASONAL', 'HOLIDAY', 'PRODUCT', 'SERVICE', 'EVENT',
  'ANNOUNCEMENT', 'LOCAL', 'PROMOTION', 'GENERAL'
);
create type public.opportunity_priority as enum ('LOW', 'MEDIUM', 'HIGH');
create type public.opportunity_status as enum (
  'NEW', 'VIEWED', 'GENERATED', 'SCHEDULED', 'DISMISSED', 'EXPIRED'
);
create type public.opportunity_refresh_status as enum (
  'RUNNING', 'SUCCEEDED', 'FAILED', 'SKIPPED'
);

create table public.opportunities (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 240),
  summary text not null check (char_length(summary) between 1 and 1000),
  category public.opportunity_category not null,
  priority public.opportunity_priority not null,
  score smallint not null check (score between 0 and 100),
  confidence numeric(4,3) not null check (confidence between 0 and 1),
  status public.opportunity_status not null default 'NEW',
  expires_at timestamptz not null,
  fingerprint text not null,
  last_seen_at timestamptz not null default now(),
  snoozed_until timestamptz,
  generated_project_id uuid references public.creative_projects(id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (brand_id, fingerprint)
);
create index opportunities_active_rank_idx
  on public.opportunities(brand_id, status, score desc, expires_at);
create index opportunities_expiry_idx
  on public.opportunities(expires_at)
  where status not in ('EXPIRED', 'DISMISSED');

alter table public.creative_projects
  add column opportunity_id uuid references public.opportunities(id) on delete set null;
create index creative_projects_opportunity_idx
  on public.creative_projects(opportunity_id)
  where opportunity_id is not null;

create table public.opportunity_category_preferences (
  brand_id uuid not null references public.brands(id) on delete cascade,
  category public.opportunity_category not null,
  muted boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (brand_id, category)
);

create table public.opportunity_suppressions (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  fingerprint text not null,
  suppressed_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (brand_id, fingerprint)
);
create index opportunity_suppressions_active_idx
  on public.opportunity_suppressions(brand_id, suppressed_until);

create table public.opportunity_refresh_logs (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  status public.opportunity_refresh_status not null default 'RUNNING',
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  candidates_collected integer not null default 0 check (candidates_collected >= 0),
  opportunities_created integer not null default 0 check (opportunities_created >= 0),
  opportunities_expired integer not null default 0 check (opportunities_expired >= 0),
  error_message text check (error_message is null or char_length(error_message) <= 1000),
  metadata jsonb not null default '{}'::jsonb
);
create unique index opportunity_refresh_running_brand_idx
  on public.opportunity_refresh_logs(brand_id)
  where status = 'RUNNING';

create trigger opportunities_set_updated_at before update on public.opportunities
  for each row execute function public.set_updated_at();
create trigger opportunity_category_preferences_set_updated_at
  before update on public.opportunity_category_preferences
  for each row execute function public.set_updated_at();
create trigger opportunity_suppressions_set_updated_at
  before update on public.opportunity_suppressions
  for each row execute function public.set_updated_at();

alter table public.opportunities enable row level security;
alter table public.opportunity_category_preferences enable row level security;
alter table public.opportunity_suppressions enable row level security;
alter table public.opportunity_refresh_logs enable row level security;

create policy opportunities_select_member on public.opportunities for select using (
  exists (
    select 1 from public.brands b where b.id = brand_id
    and public.is_workspace_member(b.workspace_id)
  )
);
create policy opportunities_write_editor on public.opportunities for all using (
  exists (
    select 1 from public.brands b where b.id = brand_id
    and public.has_workspace_role(
      b.workspace_id, array['OWNER','ADMIN','EDITOR']::public.workspace_role[]
    )
  )
) with check (
  exists (
    select 1 from public.brands b where b.id = brand_id
    and public.has_workspace_role(
      b.workspace_id, array['OWNER','ADMIN','EDITOR']::public.workspace_role[]
    )
  )
);

do $$ declare table_name text; begin
  foreach table_name in array array[
    'opportunity_category_preferences', 'opportunity_suppressions'
  ]
  loop
    execute format(
      'create policy %I_select_member on public.%I for select using (
        exists (select 1 from public.brands b where b.id = brand_id
          and public.is_workspace_member(b.workspace_id))
      )', table_name, table_name
    );
    execute format(
      'create policy %I_write_editor on public.%I for all using (
        exists (select 1 from public.brands b where b.id = brand_id
          and public.has_workspace_role(
            b.workspace_id,
            array[''OWNER'',''ADMIN'',''EDITOR'']::public.workspace_role[]))
      ) with check (
        exists (select 1 from public.brands b where b.id = brand_id
          and public.has_workspace_role(
            b.workspace_id,
            array[''OWNER'',''ADMIN'',''EDITOR'']::public.workspace_role[]))
      )', table_name, table_name
    );
  end loop;
end $$;

-- Refresh logs are operational data and remain service-role only.

