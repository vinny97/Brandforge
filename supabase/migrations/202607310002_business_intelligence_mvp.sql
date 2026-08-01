-- Customer-managed local events keep MVP recommendations grounded in data the
-- business has explicitly supplied. No third-party local-events feed is used.

create table public.brand_local_events (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 240),
  description text check (description is null or char_length(description) <= 1000),
  starts_at timestamptz not null,
  ends_at timestamptz,
  product_service_id uuid references public.products_services(id) on delete set null,
  campaign_id uuid references public.campaigns(id) on delete set null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or ends_at >= starts_at),
  check (product_service_id is not null or campaign_id is not null)
);
create index brand_local_events_active_window_idx
  on public.brand_local_events(brand_id, active, starts_at);

create trigger brand_local_events_set_updated_at
  before update on public.brand_local_events
  for each row execute function public.set_updated_at();

alter table public.brand_local_events enable row level security;
create policy brand_local_events_select_member on public.brand_local_events
for select using (
  exists (
    select 1 from public.brands b
    where b.id = brand_id and public.is_workspace_member(b.workspace_id)
  )
);
create policy brand_local_events_write_admin on public.brand_local_events
for all using (
  exists (
    select 1 from public.brands b
    where b.id = brand_id and public.has_workspace_role(
      b.workspace_id, array['OWNER','ADMIN']::public.workspace_role[]
    )
  )
) with check (
  exists (
    select 1 from public.brands b
    where b.id = brand_id and public.has_workspace_role(
      b.workspace_id, array['OWNER','ADMIN']::public.workspace_role[]
    )
  )
);
