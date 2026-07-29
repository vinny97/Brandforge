-- Explicit, workspace-owned post-registration onboarding state. The legacy
-- brands.onboarding_status remains in place while the new flow is rolled out.

create type public.workspace_onboarding_state as enum (
  'NOT_STARTED',
  'BASIC_DETAILS',
  'FAST_SCAN_RUNNING',
  'REVIEW_REQUIRED',
  'CORE_COMPLETE',
  'DEEP_SCAN_RUNNING',
  'COMPLETE',
  'FAILED_RECOVERABLE'
);

create table public.workspace_onboarding (
  workspace_id uuid primary key references public.workspaces(id) on delete cascade,
  brand_id uuid references public.brands(id) on delete set null,
  owner_user_id uuid not null references auth.users(id) on delete restrict,
  status public.workspace_onboarding_state not null default 'NOT_STARTED',
  failure_code text,
  failure_message text,
  core_completed_at timestamptz,
  deep_scan_started_at timestamptz,
  deep_scan_completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (status in ('CORE_COMPLETE', 'DEEP_SCAN_RUNNING', 'COMPLETE') and core_completed_at is not null)
    or status not in ('CORE_COMPLETE', 'DEEP_SCAN_RUNNING', 'COMPLETE')
  )
);

create index workspace_onboarding_owner_status_idx
  on public.workspace_onboarding(owner_user_id, status);
create trigger workspace_onboarding_set_updated_at
  before update on public.workspace_onboarding
  for each row execute function public.set_updated_at();

-- Existing usable workspaces must retain dashboard access when the feature is
-- enabled. Incomplete workspaces are deliberately left NOT_STARTED for the
-- later, selected-workspace rollout.
insert into public.workspace_onboarding (workspace_id, brand_id, owner_user_id, status, core_completed_at)
select
  w.id,
  b.id,
  w.created_by_user_id,
  case when b.onboarding_status = 'COMPLETE' then 'COMPLETE'::public.workspace_onboarding_state
       else 'NOT_STARTED'::public.workspace_onboarding_state end,
  case when b.onboarding_status = 'COMPLETE' then coalesce(b.onboarding_completed_at, now()) else null end
from public.workspaces w
left join lateral (
  select id, onboarding_status, onboarding_completed_at
  from public.brands
  where workspace_id = w.id
  order by updated_at desc
  limit 1
) b on true
on conflict (workspace_id) do nothing;

alter table public.workspace_onboarding enable row level security;
create policy workspace_onboarding_select_member
  on public.workspace_onboarding for select
  using (public.is_workspace_member(workspace_id));
create policy workspace_onboarding_write_owner
  on public.workspace_onboarding for all
  using (public.has_workspace_role(workspace_id, array['OWNER','ADMIN']::public.workspace_role[]))
  with check (public.has_workspace_role(workspace_id, array['OWNER','ADMIN']::public.workspace_role[]));
