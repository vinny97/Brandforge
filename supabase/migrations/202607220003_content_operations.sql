create type public.social_post_status as enum (
  'DRAFT',
  'NEEDS_APPROVAL',
  'APPROVED',
  'SCHEDULED',
  'PUBLISHING',
  'PUBLISHED',
  'FAILED',
  'CANCELLED'
);

create table public.workspace_settings (
  workspace_id uuid primary key references public.workspaces(id) on delete cascade,
  autopilot_enabled boolean not null default false,
  approval_required boolean not null default true,
  posts_per_week smallint not null default 3 check (posts_per_week between 1 and 7),
  schedule_days smallint[] not null default array[1,3,5]::smallint[],
  default_post_time time not null default '09:00',
  timezone text not null default 'Europe/London',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (schedule_days <@ array[0,1,2,3,4,5,6]::smallint[])
);

create table public.social_posts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  project_id uuid not null references public.creative_projects(id) on delete cascade,
  version_id uuid not null references public.creative_versions(id) on delete restrict,
  connection_id uuid references public.social_connections(id) on delete set null,
  status public.social_post_status not null default 'DRAFT',
  caption text not null check (char_length(caption) <= 2200),
  hashtags text[] not null default '{}',
  scheduled_for timestamptz,
  approved_by_user_id uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  published_at timestamptz,
  external_post_id text,
  external_permalink text,
  is_autopilot boolean not null default false,
  publish_attempts integer not null default 0 check (publish_attempts >= 0),
  failure_reason text,
  idempotency_key text not null unique default gen_random_uuid()::text,
  metadata jsonb not null default '{}'::jsonb,
  created_by_user_id uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (status in ('SCHEDULED','PUBLISHING','PUBLISHED') and scheduled_for is not null)
    or status not in ('SCHEDULED','PUBLISHING','PUBLISHED')
  )
);

create index social_posts_workspace_status_idx on public.social_posts(workspace_id, status, updated_at desc);
create index social_posts_schedule_idx on public.social_posts(status, scheduled_for) where scheduled_for is not null;
create index social_posts_project_idx on public.social_posts(project_id, created_at desc);

create trigger workspace_settings_set_updated_at before update on public.workspace_settings for each row execute function public.set_updated_at();
create trigger social_posts_set_updated_at before update on public.social_posts for each row execute function public.set_updated_at();

alter table public.workspace_settings enable row level security;
alter table public.social_posts enable row level security;

create policy workspace_settings_select_member on public.workspace_settings
for select using (public.is_workspace_member(workspace_id));

create policy workspace_settings_write_admin on public.workspace_settings
for all using (public.has_workspace_role(workspace_id, array['OWNER','ADMIN']::public.workspace_role[]))
with check (public.has_workspace_role(workspace_id, array['OWNER','ADMIN']::public.workspace_role[]));

create policy social_posts_select_member on public.social_posts
for select using (public.is_workspace_member(workspace_id));

create policy social_posts_write_editor on public.social_posts
for all using (public.has_workspace_role(workspace_id, array['OWNER','ADMIN','EDITOR']::public.workspace_role[]))
with check (public.has_workspace_role(workspace_id, array['OWNER','ADMIN','EDITOR']::public.workspace_role[]));

insert into public.workspace_settings (workspace_id)
select id from public.workspaces
on conflict (workspace_id) do nothing;

insert into public.social_posts (
  workspace_id,
  project_id,
  version_id,
  status,
  caption,
  hashtags,
  created_by_user_id
)
select distinct on (p.id)
  p.workspace_id,
  p.id,
  v.id,
  'DRAFT'::public.social_post_status,
  v.caption,
  v.hashtags,
  p.created_by_user_id
from public.creative_projects p
join public.creative_versions v on v.project_id = p.id
where p.status = 'READY'
order by p.id, v.version_number desc;

comment on table public.workspace_settings is 'Workspace-level autopilot, approval and publishing cadence preferences.';
comment on table public.social_posts is 'Operational Instagram post records. Provider tokens remain in Composio.';
