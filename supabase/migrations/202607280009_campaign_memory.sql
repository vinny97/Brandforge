-- Compact, bounded learning signals for a Campaign. Operational records remain
-- the source of truth; this table is a replaceable projection only.

create table if not exists public.campaign_memory (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  campaign_channel_id uuid references public.campaign_channels(id) on delete set null,
  memory_type text not null check (memory_type in (
    'REVIEW_APPROVAL',
    'REVIEW_REJECTION',
    'REVIEW_CANCELLATION',
    'PUBLISH_SUCCESS',
    'PUBLISH_FAILURE',
    'GENERATION_FAILURE'
  )),
  content text not null check (char_length(content) between 1 and 2000),
  value jsonb not null default '{}'::jsonb
    check (jsonb_typeof(value) = 'object'),
  source_activity_event_id uuid references public.campaign_activity_events(id) on delete set null,
  source_social_post_id uuid references public.social_posts(id) on delete set null,
  source_execution_slot_id uuid references public.campaign_execution_slots(id) on delete set null,
  fingerprint text not null check (char_length(fingerprint) between 1 and 300),
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (campaign_id, memory_type, fingerprint)
);

create index if not exists campaign_memory_campaign_active_idx
  on public.campaign_memory(campaign_id, expires_at, updated_at desc);
create index if not exists campaign_memory_channel_idx
  on public.campaign_memory(campaign_channel_id, memory_type)
  where campaign_channel_id is not null;

create trigger campaign_memory_set_updated_at
before update on public.campaign_memory
for each row execute function public.set_updated_at();

alter table public.campaign_memory enable row level security;

create policy campaign_memory_select_member
  on public.campaign_memory for select
  using (public.is_workspace_member(workspace_id));

create policy campaign_memory_write_editor
  on public.campaign_memory for all
  using (public.has_workspace_role(
    workspace_id,
    array['OWNER','ADMIN','EDITOR']::public.workspace_role[]
  ))
  with check (public.has_workspace_role(
    workspace_id,
    array['OWNER','ADMIN','EDITOR']::public.workspace_role[]
  ));
