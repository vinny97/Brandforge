-- One generic, deterministic Campaign execution record per channel and local slot.

do $$ begin
  alter table public.campaign_channels
    add constraint campaign_channels_id_scope_key unique (id, workspace_id, brand_id, campaign_id);
exception when duplicate_object then null;
end $$;

create table public.campaign_execution_slots (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  campaign_channel_id uuid not null references public.campaign_channels(id) on delete cascade,
  campaign_item_id uuid references public.campaign_items(id) on delete set null,
  scheduled_for timestamptz not null,
  local_schedule_key text not null,
  slot_revision integer not null default 1 check (slot_revision > 0),
  idempotency_key text not null unique,
  status text not null default 'PROPOSED' check (status in (
    'PROPOSED','MATERIALIZED','QUEUED','GENERATING','NEEDS_APPROVAL','SCHEDULED',
    'PUBLISHED','SKIPPED','CANCELLED','BLOCKED','FAILED'
  )),
  format text not null,
  effective_publishing_mode text not null check (effective_publishing_mode in ('DRAFT','APPROVAL','AUTOPILOT')),
  project_id uuid references public.creative_projects(id) on delete set null,
  creative_version_id uuid references public.creative_versions(id) on delete set null,
  social_post_id uuid unique references public.social_posts(id) on delete set null,
  generation_job_id uuid unique references public.generation_jobs(id) on delete set null,
  credit_reservation_key text unique,
  skip_reason text,
  blocked_reason text,
  failure_code text,
  user_modified_at timestamptz,
  skipped_at timestamptz,
  cancelled_at timestamptz,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint campaign_execution_slots_campaign_scope_fk
    foreign key (campaign_id, workspace_id, brand_id)
    references public.campaigns(id, workspace_id, brand_id) on delete cascade,
  constraint campaign_execution_slots_channel_scope_fk
    foreign key (campaign_channel_id, workspace_id, brand_id, campaign_id)
    references public.campaign_channels(id, workspace_id, brand_id, campaign_id) on delete cascade,
  unique (campaign_channel_id, local_schedule_key, slot_revision)
);

alter table public.campaign_items
  add column campaign_channel_id uuid references public.campaign_channels(id) on delete set null;

alter table public.social_posts
  add column campaign_id uuid references public.campaigns(id) on delete set null,
  add column campaign_channel_id uuid references public.campaign_channels(id) on delete set null,
  add column format text,
  add column requested_publishing_mode text check (requested_publishing_mode in ('DRAFT','APPROVAL','AUTOPILOT')),
  add column effective_publishing_mode text check (effective_publishing_mode in ('DRAFT','APPROVAL','AUTOPILOT'));

alter table public.generation_jobs
  add column campaign_channel_id uuid references public.campaign_channels(id) on delete set null;

create index campaign_execution_slots_campaign_status_schedule_idx
  on public.campaign_execution_slots(campaign_id, status, scheduled_for);
create index campaign_execution_slots_workspace_schedule_idx
  on public.campaign_execution_slots(workspace_id, scheduled_for);
create index campaign_execution_slots_channel_status_idx
  on public.campaign_execution_slots(campaign_channel_id, status);
create index social_posts_campaign_schedule_idx
  on public.social_posts(campaign_id, scheduled_for) where campaign_id is not null;
create index social_posts_campaign_channel_schedule_idx
  on public.social_posts(campaign_channel_id, status, scheduled_for) where campaign_channel_id is not null;

create trigger campaign_execution_slots_set_updated_at
before update on public.campaign_execution_slots
for each row execute function public.set_updated_at();

alter table public.campaign_execution_slots enable row level security;

create policy campaign_execution_slots_select_member on public.campaign_execution_slots
for select using (public.is_workspace_member(workspace_id));
create policy campaign_execution_slots_write_editor on public.campaign_execution_slots
for all using (
  public.has_workspace_role(workspace_id, array['OWNER','ADMIN','EDITOR']::public.workspace_role[])
) with check (
  public.has_workspace_role(workspace_id, array['OWNER','ADMIN','EDITOR']::public.workspace_role[])
);
