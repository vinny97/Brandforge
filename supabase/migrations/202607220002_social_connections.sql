create type public.social_provider as enum ('INSTAGRAM');
create type public.social_connection_status as enum ('PENDING', 'ACTIVE', 'FAILED', 'EXPIRED', 'DISABLED');

create table public.social_connections (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  connected_by_user_id uuid not null references auth.users(id),
  provider public.social_provider not null,
  composio_connected_account_id text,
  status public.social_connection_status not null default 'PENDING',
  account_external_id text,
  account_name text,
  oauth_state_hash text not null unique,
  last_verified_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index social_connections_workspace_idx on public.social_connections(workspace_id, provider, updated_at desc);
create index social_connections_composio_idx on public.social_connections(composio_connected_account_id);
create trigger social_connections_set_updated_at before update on public.social_connections for each row execute function public.set_updated_at();

alter table public.social_connections enable row level security;

create policy social_connections_select_member on public.social_connections
for select using (public.is_workspace_member(workspace_id));

create policy social_connections_insert_admin on public.social_connections
for insert with check (
  connected_by_user_id = auth.uid()
  and public.has_workspace_role(workspace_id, array['OWNER','ADMIN']::public.workspace_role[])
);

create policy social_connections_update_admin on public.social_connections
for update using (public.has_workspace_role(workspace_id, array['OWNER','ADMIN']::public.workspace_role[]))
with check (public.has_workspace_role(workspace_id, array['OWNER','ADMIN']::public.workspace_role[]));

comment on table public.social_connections is 'Stores provider identifiers and status only. OAuth access and refresh tokens remain in Composio.';
