-- Phase 3: Context Hub Engine.
-- Raw provider facts are service-role only. Brand-owned configuration has RLS.

create type public.context_category as enum (
  'WEATHER',
  'HOLIDAYS',
  'SEASONS',
  'MARKETING_MOMENTS',
  'FOOTBALL',
  'BOXING',
  'F1'
);

create type public.context_event_type as enum (
  'HOLIDAY',
  'WEEKEND',
  'SEASON',
  'MARKETING_MOMENT'
);

create type public.context_sport as enum ('FOOTBALL', 'BOXING', 'F1');
create type public.context_sports_entity_type as enum (
  'TEAM',
  'LEAGUE',
  'FIGHTER',
  'PROMOTION',
  'SERIES'
);
create type public.context_sync_status as enum (
  'RUNNING',
  'SUCCEEDED',
  'FAILED',
  'SKIPPED'
);

create table public.context_locations (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null unique references public.brands(id) on delete cascade,
  provider text not null default 'OPEN_METEO',
  provider_location_id text not null,
  location_key text not null,
  display_name text not null check (char_length(display_name) between 1 and 240),
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  country_code text not null check (country_code ~ '^[A-Z]{2}$'),
  subdivision_code text,
  timezone text not null check (char_length(timezone) between 1 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index context_locations_location_key_idx
  on public.context_locations(location_key);
create index context_locations_country_idx
  on public.context_locations(country_code, subdivision_code);

create table public.brand_sports_interests (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  sport public.context_sport not null,
  entity_type public.context_sports_entity_type not null,
  provider text not null default 'THESPORTSDB',
  provider_entity_id text not null,
  name text not null check (char_length(name) between 1 and 180),
  enabled boolean not null default true,
  priority smallint not null default 3 check (priority between 1 and 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (brand_id, provider, provider_entity_id)
);
create index brand_sports_interests_brand_idx
  on public.brand_sports_interests(brand_id, enabled, priority desc);
create index brand_sports_interests_provider_idx
  on public.brand_sports_interests(provider, provider_entity_id)
  where enabled;

create table public.context_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  external_id text not null,
  event_type public.context_event_type not null,
  category public.context_category not null,
  name text not null check (char_length(name) between 1 and 240),
  starts_at timestamptz not null,
  ends_at timestamptz,
  country_code text check (
    country_code is null or country_code ~ '^[A-Z]{2}$'
  ),
  subdivision_codes text[] not null default '{}',
  hemisphere text check (
    hemisphere is null or hemisphere in ('NORTHERN', 'SOUTHERN')
  ),
  facts jsonb not null default '{}'::jsonb,
  observed_at timestamptz not null default now(),
  expires_at timestamptz not null,
  unique (provider, external_id)
);
create index context_events_window_idx
  on public.context_events(starts_at, expires_at);
create index context_events_country_idx
  on public.context_events(country_code, category, starts_at);

create table public.context_weather (
  id uuid primary key default gen_random_uuid(),
  provider text not null default 'OPEN_METEO',
  location_key text not null,
  forecast_date date not null,
  timezone text not null,
  weather_code integer not null,
  condition text not null,
  temperature_min_c numeric(5,2) not null,
  temperature_max_c numeric(5,2) not null,
  precipitation_probability integer not null check (
    precipitation_probability between 0 and 100
  ),
  facts jsonb not null default '{}'::jsonb,
  observed_at timestamptz not null default now(),
  expires_at timestamptz not null,
  unique (provider, location_key, forecast_date)
);
create index context_weather_location_window_idx
  on public.context_weather(location_key, forecast_date, expires_at);

create table public.context_sports_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null default 'THESPORTSDB',
  external_id text not null,
  sport public.context_sport not null,
  competition text,
  event_name text not null check (char_length(event_name) between 1 and 300),
  participants text[] not null default '{}',
  provider_entity_ids text[] not null default '{}',
  starts_at timestamptz not null,
  source_timezone text not null default 'UTC',
  status text not null default 'SCHEDULED',
  country_code text check (
    country_code is null or country_code ~ '^[A-Z]{2}$'
  ),
  facts jsonb not null default '{}'::jsonb,
  observed_at timestamptz not null default now(),
  expires_at timestamptz not null,
  unique (provider, external_id)
);
create index context_sports_events_window_idx
  on public.context_sports_events(sport, starts_at, expires_at);
create index context_sports_events_entities_idx
  on public.context_sports_events using gin(provider_entity_ids);

create table public.context_sync_logs (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  scope_key text not null,
  status public.context_sync_status not null default 'RUNNING',
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  records_processed integer not null default 0 check (records_processed >= 0),
  error_message text check (
    error_message is null or char_length(error_message) <= 1000
  ),
  metadata jsonb not null default '{}'::jsonb
);
create unique index context_sync_logs_running_scope_idx
  on public.context_sync_logs(provider, scope_key)
  where status = 'RUNNING';
create index context_sync_logs_recent_idx
  on public.context_sync_logs(provider, started_at desc);

create trigger context_locations_set_updated_at
  before update on public.context_locations
  for each row execute function public.set_updated_at();
create trigger brand_sports_interests_set_updated_at
  before update on public.brand_sports_interests
  for each row execute function public.set_updated_at();

alter table public.context_locations enable row level security;
alter table public.brand_sports_interests enable row level security;
alter table public.context_events enable row level security;
alter table public.context_weather enable row level security;
alter table public.context_sports_events enable row level security;
alter table public.context_sync_logs enable row level security;

create policy context_locations_select_member
  on public.context_locations for select using (
    exists (
      select 1 from public.brands b
      where b.id = brand_id and public.is_workspace_member(b.workspace_id)
    )
  );
create policy context_locations_write_admin
  on public.context_locations for all using (
    exists (
      select 1 from public.brands b
      where b.id = brand_id and public.has_workspace_role(
        b.workspace_id,
        array['OWNER','ADMIN']::public.workspace_role[]
      )
    )
  ) with check (
    exists (
      select 1 from public.brands b
      where b.id = brand_id and public.has_workspace_role(
        b.workspace_id,
        array['OWNER','ADMIN']::public.workspace_role[]
      )
    )
  );

create policy brand_sports_interests_select_member
  on public.brand_sports_interests for select using (
    exists (
      select 1 from public.brands b
      where b.id = brand_id and public.is_workspace_member(b.workspace_id)
    )
  );
create policy brand_sports_interests_write_admin
  on public.brand_sports_interests for all using (
    exists (
      select 1 from public.brands b
      where b.id = brand_id and public.has_workspace_role(
        b.workspace_id,
        array['OWNER','ADMIN']::public.workspace_role[]
      )
    )
  ) with check (
    exists (
      select 1 from public.brands b
      where b.id = brand_id and public.has_workspace_role(
        b.workspace_id,
        array['OWNER','ADMIN']::public.workspace_role[]
      )
    )
  );

-- A short-lived database lease prevents overlapping serverless cron executions.
create or replace function public.try_claim_context_sync(
  provider_name text,
  requested_scope text,
  stale_after_minutes integer default 30
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare claimed_id uuid;
begin
  update public.context_sync_logs
  set status = 'FAILED',
      completed_at = now(),
      error_message = 'Refresh lease expired.'
  where provider = provider_name
    and scope_key = requested_scope
    and status = 'RUNNING'
    and started_at < now() - make_interval(mins => stale_after_minutes);

  insert into public.context_sync_logs(provider, scope_key)
  values (provider_name, requested_scope)
  on conflict do nothing
  returning id into claimed_id;

  return claimed_id;
end;
$$;

revoke all on function public.try_claim_context_sync(text, text, integer)
  from public, anon, authenticated;
grant execute on function public.try_claim_context_sync(text, text, integer)
  to service_role;

