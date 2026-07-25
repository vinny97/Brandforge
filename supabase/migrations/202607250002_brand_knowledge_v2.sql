-- Brand Knowledge Engine v2.
-- Additive only: existing brand and onboarding columns remain the source of
-- identity, voice, audience and asset data.

create type public.brand_business_type as enum (
  'SPORTS_BAR', 'RESTAURANT', 'CAFE', 'GYM', 'SALON', 'DENTIST', 'HOTEL',
  'RETAIL', 'OTHER'
);

create type public.brand_goal_type as enum (
  'INCREASE_BOOKINGS', 'INCREASE_WALK_INS', 'SELL_PRODUCTS',
  'INCREASE_FOLLOWERS', 'PROMOTE_EVENTS', 'WEBSITE_TRAFFIC',
  'LEAD_GENERATION'
);

create type public.day_of_week as enum (
  'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'
);

alter table public.brands
  add column if not exists business_type public.brand_business_type;

create table public.brand_industry_tags (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  tag text not null check (char_length(tag) between 1 and 80),
  created_at timestamptz not null default now(),
  unique (brand_id, tag)
);
create index brand_industry_tags_brand_idx
  on public.brand_industry_tags(brand_id);

create table public.brand_goals (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  goal_type public.brand_goal_type not null,
  priority smallint not null check (priority between 1 and 5),
  created_at timestamptz not null default now(),
  unique (brand_id, goal_type)
);
create index brand_goals_brand_priority_idx
  on public.brand_goals(brand_id, priority desc);

create table public.brand_context_preferences (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  category text not null check (char_length(category) between 1 and 100),
  enabled boolean not null default true,
  priority smallint not null default 3 check (priority between 1 and 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (brand_id, category)
);
create index brand_context_preferences_brand_priority_idx
  on public.brand_context_preferences(brand_id, enabled, priority desc);

create table public.brand_seasonal_products (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  product_name text not null check (char_length(product_name) between 1 and 160),
  start_month smallint not null check (start_month between 1 and 12),
  end_month smallint not null check (end_month between 1 and 12),
  description text check (description is null or char_length(description) <= 1000),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index brand_seasonal_products_brand_active_idx
  on public.brand_seasonal_products(brand_id, active, start_month);

create table public.brand_operating_hours (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  day_of_week public.day_of_week not null,
  day_number smallint generated always as (
    case day_of_week
      when 'MONDAY' then 1 when 'TUESDAY' then 2 when 'WEDNESDAY' then 3
      when 'THURSDAY' then 4 when 'FRIDAY' then 5 when 'SATURDAY' then 6
      when 'SUNDAY' then 7
    end
  ) stored,
  opens_at time,
  closes_at time,
  closed boolean not null default false,
  service_periods text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (brand_id, day_of_week),
  check (
    (closed and opens_at is null and closes_at is null)
    or (not closed and opens_at is not null and closes_at is not null)
  ),
  check (
    service_periods <@ array[
      'BREAKFAST', 'LUNCH', 'DINNER', 'LATE_NIGHT', 'HAPPY_HOUR'
    ]::text[]
  )
);
create index brand_operating_hours_brand_day_idx
  on public.brand_operating_hours(brand_id, day_number);

create trigger brand_context_preferences_set_updated_at
  before update on public.brand_context_preferences
  for each row execute function public.set_updated_at();
create trigger brand_seasonal_products_set_updated_at
  before update on public.brand_seasonal_products
  for each row execute function public.set_updated_at();
create trigger brand_operating_hours_set_updated_at
  before update on public.brand_operating_hours
  for each row execute function public.set_updated_at();

alter table public.brand_industry_tags enable row level security;
alter table public.brand_goals enable row level security;
alter table public.brand_context_preferences enable row level security;
alter table public.brand_seasonal_products enable row level security;
alter table public.brand_operating_hours enable row level security;

do $$ declare table_name text; begin
  foreach table_name in array array[
    'brand_industry_tags',
    'brand_goals',
    'brand_context_preferences',
    'brand_seasonal_products',
    'brand_operating_hours'
  ]
  loop
    execute format(
      'create policy %I_select_member on public.%I for select using (
        exists (
          select 1 from public.brands b
          where b.id = brand_id and public.is_workspace_member(b.workspace_id)
        )
      )',
      table_name,
      table_name
    );
    execute format(
      'create policy %I_write_admin on public.%I for all using (
        exists (
          select 1 from public.brands b
          where b.id = brand_id and public.has_workspace_role(
            b.workspace_id, array[''OWNER'',''ADMIN'']::public.workspace_role[]
          )
        )
      ) with check (
        exists (
          select 1 from public.brands b
          where b.id = brand_id and public.has_workspace_role(
            b.workspace_id, array[''OWNER'',''ADMIN'']::public.workspace_role[]
          )
        )
      )',
      table_name,
      table_name
    );
  end loop;
end $$;
