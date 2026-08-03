-- Quick-scan preview content is deliberately separate from the main campaign
-- domain. It lets us persist a useful, reviewable plan before a customer has
-- paid for high-resolution renders or scheduling.

alter type public.workspace_onboarding_state add value if not exists 'CREATING_CONTENT_PLAN';
alter type public.workspace_onboarding_state add value if not exists 'GENERATING_PREVIEW_POSTS';
alter type public.workspace_onboarding_state add value if not exists 'PREVIEW_READY';
alter type public.workspace_onboarding_state add value if not exists 'AWAITING_UPGRADE';

create table public.onboarding_preview_batches (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  research_run_id uuid references public.business_research_runs(id) on delete set null,
  version integer not null default 1 check (version > 0),
  business_type text not null default 'OTHER',
  status text not null default 'PLANNING' check (status in ('PLANNING', 'READY', 'FAILED', 'UNLOCKED')),
  period_label text not null default 'Your next two weeks of content',
  source_evidence_ids uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (brand_id, version)
);
create index onboarding_preview_batches_workspace_status_idx
  on public.onboarding_preview_batches(workspace_id, status, created_at desc);
create trigger onboarding_preview_batches_set_updated_at
  before update on public.onboarding_preview_batches
  for each row execute function public.set_updated_at();

create table public.onboarding_preview_items (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.onboarding_preview_batches(id) on delete cascade,
  item_key text not null,
  platform text not null,
  format text not null,
  objective text not null,
  content_pillar text not null,
  topic text not null,
  headline text,
  caption text,
  cta text,
  rationale text not null,
  recommended_day smallint check (recommended_day between 1 and 14),
  template_key text,
  asset_id uuid,
  rendered_media_id uuid,
  preview_score numeric(6,3),
  preview_rank smallint,
  access_state text not null check (access_state in ('FREE_PREVIEW', 'LOCKED', 'UNLOCKED', 'DISCARDED')),
  generation_status text not null default 'COPY_READY' check (generation_status in ('PLANNED', 'COPY_READY', 'MEDIA_READY', 'COMPLETE', 'FAILED')),
  source_evidence_ids uuid[] not null default '{}',
  unsupported_claim_flags text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (batch_id, item_key)
);
create index onboarding_preview_items_batch_access_idx
  on public.onboarding_preview_items(batch_id, access_state, preview_rank);
create trigger onboarding_preview_items_set_updated_at
  before update on public.onboarding_preview_items
  for each row execute function public.set_updated_at();

alter table public.onboarding_preview_batches enable row level security;
alter table public.onboarding_preview_items enable row level security;
create policy onboarding_preview_batches_select_member
  on public.onboarding_preview_batches for select
  using (public.is_workspace_member(workspace_id));
create policy onboarding_preview_batches_write_editor
  on public.onboarding_preview_batches for all
  using (public.has_workspace_role(workspace_id, array['OWNER','ADMIN','EDITOR']::public.workspace_role[]))
  with check (public.has_workspace_role(workspace_id, array['OWNER','ADMIN','EDITOR']::public.workspace_role[]));
create policy onboarding_preview_items_select_member
  on public.onboarding_preview_items for select
  using (exists (
    select 1 from public.onboarding_preview_batches batch
    where batch.id = onboarding_preview_items.batch_id
      and public.is_workspace_member(batch.workspace_id)
  ));
create policy onboarding_preview_items_write_editor
  on public.onboarding_preview_items for all
  using (exists (
    select 1 from public.onboarding_preview_batches batch
    where batch.id = onboarding_preview_items.batch_id
      and public.has_workspace_role(batch.workspace_id, array['OWNER','ADMIN','EDITOR']::public.workspace_role[])
  ))
  with check (exists (
    select 1 from public.onboarding_preview_batches batch
    where batch.id = onboarding_preview_items.batch_id
      and public.has_workspace_role(batch.workspace_id, array['OWNER','ADMIN','EDITOR']::public.workspace_role[])
  ));
