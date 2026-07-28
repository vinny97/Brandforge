create table if not exists public.autopilot_plans (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  state text not null default 'DRAFT' check (state in ('DRAFT','ACTIVE','PAUSED')),
  setup_step smallint not null default 1 check (setup_step between 1 and 5),
  business_type text,
  goals text[] not null default '{}',
  posts_per_week smallint not null default 3 check (posts_per_week between 1 and 7),
  schedule_days smallint[] not null default array[1,3,5]::smallint[],
  default_post_time time not null default '09:00',
  timezone text not null default 'Europe/London',
  approval_required boolean not null default true,
  brand_voice_override text,
  content_preferences jsonb not null default '{}'::jsonb,
  activated_at timestamptz,
  paused_at timestamptz,
  created_by_user_id uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (brand_id),
  check (schedule_days <@ array[0,1,2,3,4,5,6]::smallint[])
);

create table if not exists public.autopilot_plan_platforms (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.autopilot_plans(id) on delete cascade,
  provider public.social_provider not null,
  connection_id uuid references public.social_connections(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (plan_id, provider)
);

create table if not exists public.autopilot_content_sets (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.autopilot_plans(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  master_project_id uuid references public.creative_projects(id) on delete set null,
  scheduled_for timestamptz not null,
  strategy jsonb not null default '{}'::jsonb,
  idempotency_key text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.autopilot_content_variants (
  id uuid primary key default gen_random_uuid(),
  content_set_id uuid not null references public.autopilot_content_sets(id) on delete cascade,
  provider public.social_provider not null,
  connection_id uuid references public.social_connections(id) on delete set null,
  project_id uuid references public.creative_projects(id) on delete set null,
  social_post_id uuid references public.social_posts(id) on delete set null,
  status text not null default 'QUEUED' check (status in ('QUEUED','GENERATING','READY','FAILED','PUBLISHED')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (content_set_id, provider)
);

create table if not exists public.autopilot_activity_events (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.autopilot_plans(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  event_type text not null,
  message text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists autopilot_plans_workspace_state_idx on public.autopilot_plans(workspace_id, state);
create index if not exists autopilot_sets_plan_schedule_idx on public.autopilot_content_sets(plan_id, scheduled_for);
create index if not exists autopilot_activity_plan_created_idx on public.autopilot_activity_events(plan_id, created_at desc);
create trigger autopilot_plans_set_updated_at before update on public.autopilot_plans for each row execute function public.set_updated_at();
create trigger autopilot_plan_platforms_set_updated_at before update on public.autopilot_plan_platforms for each row execute function public.set_updated_at();
create trigger autopilot_content_sets_set_updated_at before update on public.autopilot_content_sets for each row execute function public.set_updated_at();
create trigger autopilot_content_variants_set_updated_at before update on public.autopilot_content_variants for each row execute function public.set_updated_at();

alter table public.autopilot_plans enable row level security;
alter table public.autopilot_plan_platforms enable row level security;
alter table public.autopilot_content_sets enable row level security;
alter table public.autopilot_content_variants enable row level security;
alter table public.autopilot_activity_events enable row level security;

create policy autopilot_plans_select_member on public.autopilot_plans for select using (public.is_workspace_member(workspace_id));
create policy autopilot_plans_write_editor on public.autopilot_plans for all using (public.has_workspace_role(workspace_id, array['OWNER','ADMIN','EDITOR']::public.workspace_role[])) with check (public.has_workspace_role(workspace_id, array['OWNER','ADMIN','EDITOR']::public.workspace_role[]));
create policy autopilot_platforms_select_member on public.autopilot_plan_platforms for select using (exists (select 1 from public.autopilot_plans p where p.id = plan_id and public.is_workspace_member(p.workspace_id)));
create policy autopilot_platforms_write_editor on public.autopilot_plan_platforms for all using (exists (select 1 from public.autopilot_plans p where p.id = plan_id and public.has_workspace_role(p.workspace_id, array['OWNER','ADMIN','EDITOR']::public.workspace_role[]))) with check (exists (select 1 from public.autopilot_plans p where p.id = plan_id and public.has_workspace_role(p.workspace_id, array['OWNER','ADMIN','EDITOR']::public.workspace_role[])));
create policy autopilot_sets_select_member on public.autopilot_content_sets for select using (public.is_workspace_member(workspace_id));
create policy autopilot_variants_select_member on public.autopilot_content_variants for select using (exists (select 1 from public.autopilot_content_sets s where s.id = content_set_id and public.is_workspace_member(s.workspace_id)));
create policy autopilot_activity_select_member on public.autopilot_activity_events for select using (public.is_workspace_member(workspace_id));

comment on table public.autopilot_plans is 'Per-brand Weekly Plan configuration backing BrandForge Autopilot.';
comment on table public.autopilot_content_sets is 'A master content opportunity faned out into platform-specific Autopilot variants.';
