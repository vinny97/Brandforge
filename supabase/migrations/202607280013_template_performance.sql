create table public.template_performance_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  creative_version_id uuid references public.creative_versions(id) on delete set null,
  template_id text not null,
  template_version integer not null check (template_version > 0),
  event_type text not null check (event_type in ('RENDERED','APPROVED','EDITED','FAILED')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index template_performance_events_brand_idx on public.template_performance_events (brand_id, template_id, template_version, created_at desc);

create table public.template_status_overrides (
  template_id text not null,
  template_version integer not null check (template_version > 0),
  status text not null check (status in ('QUALIFIED','DISABLED')),
  reason text not null,
  updated_at timestamptz not null default now(),
  primary key (template_id, template_version)
);

alter table public.template_performance_events enable row level security;
alter table public.template_status_overrides enable row level security;

create policy template_performance_events_select_member on public.template_performance_events
for select using (public.is_workspace_member(workspace_id));
create policy template_status_overrides_select_authenticated on public.template_status_overrides
for select using (auth.uid() is not null);
