-- Additive Campaign channel strategy foundation. Historic campaigns remain valid.

do $$ begin
  alter table public.campaigns
    add constraint campaigns_id_workspace_brand_key unique (id, workspace_id, brand_id);
exception when duplicate_object then null;
end $$;

do $$ begin
  alter table public.social_connections
    add constraint social_connections_id_workspace_provider_key unique (id, workspace_id, provider);
exception when duplicate_object then null;
end $$;

create table public.campaign_channels (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  provider public.social_provider not null,
  connection_id uuid references public.social_connections(id) on delete set null,
  status text not null default 'DRAFT' check (status in ('DRAFT','READY','ACTIVE','PAUSED','BLOCKED','COMPLETED','FAILED')),
  requested_publishing_mode text not null default 'DRAFT' check (requested_publishing_mode in ('DRAFT','APPROVAL','AUTOPILOT')),
  effective_publishing_mode text not null default 'DRAFT' check (effective_publishing_mode in ('DRAFT','APPROVAL','AUTOPILOT')),
  capability_reason text,
  formats text[] not null default '{}',
  cadence jsonb not null default '{}'::jsonb check (jsonb_typeof(cadence) = 'object'),
  strategy jsonb not null default '{}'::jsonb check (jsonb_typeof(strategy) = 'object'),
  timezone text,
  schedule_revision integer not null default 1 check (schedule_revision > 0),
  paused_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint campaign_channels_campaign_scope_fk
    foreign key (campaign_id, workspace_id, brand_id)
    references public.campaigns(id, workspace_id, brand_id) on delete cascade,
  constraint campaign_channels_connection_scope_fk
    foreign key (connection_id, workspace_id, provider)
    references public.social_connections(id, workspace_id, provider) on delete set null (connection_id),
  unique (campaign_id, provider)
);

create index campaign_channels_workspace_brand_status_idx
  on public.campaign_channels(workspace_id, brand_id, status);
create index campaign_channels_campaign_status_idx
  on public.campaign_channels(campaign_id, status);
create index campaign_channels_connection_idx
  on public.campaign_channels(connection_id) where connection_id is not null;
create index campaign_channels_active_ready_idx
  on public.campaign_channels(workspace_id, brand_id, provider)
  where status in ('ACTIVE', 'READY');

create trigger campaign_channels_set_updated_at
before update on public.campaign_channels
for each row execute function public.set_updated_at();

alter table public.campaign_channels enable row level security;

create policy campaign_channels_select_member on public.campaign_channels
for select using (public.is_workspace_member(workspace_id));
create policy campaign_channels_write_editor on public.campaign_channels
for all using (
  public.has_workspace_role(workspace_id, array['OWNER','ADMIN','EDITOR']::public.workspace_role[])
) with check (
  public.has_workspace_role(workspace_id, array['OWNER','ADMIN','EDITOR']::public.workspace_role[])
);
