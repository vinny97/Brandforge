-- Internal Testing Centre: references real tenant records; it never duplicates them.
create table public.internal_test_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  approved_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.internal_test_workspaces (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null unique references public.workspaces(id) on delete restrict,
  brand_id uuid not null unique references public.brands(id) on delete restrict,
  created_by uuid not null references auth.users(id) on delete restrict,
  name text not null check (char_length(name) between 2 and 120),
  business_category text not null,
  source_website text,
  status text not null default 'ACTIVE' check (status in ('ACTIVE','ARCHIVED')),
  billing_mode text not null default 'INTERNAL_TEST' check (billing_mode = 'INTERNAL_TEST'),
  publishing_disabled boolean not null default true check (publishing_disabled),
  notes text,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.internal_test_workspace_members (
  internal_test_workspace_id uuid not null references public.internal_test_workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'MANAGER' check (role in ('MANAGER','VIEWER')),
  created_at timestamptz not null default now(),
  primary key (internal_test_workspace_id, user_id)
);

create table public.internal_test_sessions (
  id uuid primary key default gen_random_uuid(),
  internal_test_workspace_id uuid not null references public.internal_test_workspaces(id) on delete restrict,
  workspace_id uuid not null references public.workspaces(id) on delete restrict,
  brand_id uuid not null references public.brands(id) on delete restrict,
  title text not null check (char_length(title) between 2 and 160),
  session_type text not null default 'MANUAL_IMAGE',
  input_brief text,
  format text not null default 'IMAGE',
  platform text not null default 'INSTAGRAM',
  campaign_id uuid references public.campaigns(id) on delete set null,
  created_by uuid not null references auth.users(id) on delete restrict,
  status text not null default 'ACTIVE' check (status in ('ACTIVE','ARCHIVED','COMPLETE')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, workspace_id, brand_id)
);

create table public.internal_test_attempts (
  id uuid primary key default gen_random_uuid(),
  internal_test_session_id uuid not null references public.internal_test_sessions(id) on delete restrict,
  attempt_number integer not null check (attempt_number > 0),
  creative_version_id uuid references public.creative_versions(id) on delete set null,
  project_id uuid references public.creative_projects(id) on delete set null,
  post_id uuid references public.social_posts(id) on delete set null,
  campaign_id uuid references public.campaigns(id) on delete set null,
  asset_id uuid references public.assets(id) on delete set null,
  output_asset_id uuid references public.assets(id) on delete set null,
  template_id text,
  template_version integer,
  generation_job_id uuid references public.generation_jobs(id) on delete set null,
  renderer_version text,
  render_metadata jsonb not null default '{}'::jsonb,
  qa_result jsonb not null default '{}'::jsonb,
  simulated_credit_estimate integer not null default 0 check (simulated_credit_estimate >= 0),
  simulated_credit_final integer,
  duration_ms integer check (duration_ms is null or duration_ms >= 0),
  fallback_path text,
  internal_outcome text check (internal_outcome in ('PREFERRED','USABLE','NEEDS_WORK','UNUSABLE')),
  internal_notes text,
  created_at timestamptz not null default now(),
  unique (internal_test_session_id, attempt_number)
);

create table public.internal_test_credit_events (
  id uuid primary key default gen_random_uuid(),
  internal_test_workspace_id uuid not null references public.internal_test_workspaces(id) on delete restrict,
  internal_test_attempt_id uuid references public.internal_test_attempts(id) on delete set null,
  idempotency_key text not null unique,
  event_type text not null check (event_type in ('RESERVED','FINALIZED','REVERSED')),
  amount integer not null check (amount >= 0),
  action text not null,
  status text not null check (status in ('RESERVED','FINALIZED','REVERSED')),
  reason_code text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index internal_test_workspaces_status_idx on public.internal_test_workspaces(status, created_at desc);
create index internal_test_sessions_workspace_idx on public.internal_test_sessions(internal_test_workspace_id, created_at desc);
create index internal_test_attempts_session_idx on public.internal_test_attempts(internal_test_session_id, attempt_number desc);
create index internal_test_credit_events_workspace_idx on public.internal_test_credit_events(internal_test_workspace_id, created_at desc);

create or replace function public.internal_test_session_tenant_check() returns trigger language plpgsql as $$
begin
  if not exists (
    select 1 from public.internal_test_workspaces itw
    where itw.id = new.internal_test_workspace_id
      and itw.workspace_id = new.workspace_id
      and itw.brand_id = new.brand_id
  ) then raise exception 'internal_test_session_tenant_mismatch'; end if;
  return new;
end; $$;
create trigger internal_test_sessions_tenant_check before insert or update on public.internal_test_sessions
for each row execute function public.internal_test_session_tenant_check();

do $$ declare table_name text; begin
  foreach table_name in array array['internal_test_workspaces','internal_test_sessions','internal_test_credit_events']
  loop execute format('create trigger %I_set_updated_at before update on public.%I for each row execute function public.set_updated_at()', table_name, table_name); end loop;
end $$;

alter table public.internal_test_admins enable row level security;
alter table public.internal_test_workspaces enable row level security;
alter table public.internal_test_workspace_members enable row level security;
alter table public.internal_test_sessions enable row level security;
alter table public.internal_test_attempts enable row level security;
alter table public.internal_test_credit_events enable row level security;
-- No client policies: approved internal access is deliberately server-only.
