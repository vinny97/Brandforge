-- E7 private, durable localized-image edit records. Source images are never overwritten.
alter type public.asset_type add value if not exists 'LOCALIZED_EDIT_MASK';
alter type public.asset_type add value if not exists 'LOCALIZED_EDIT_RAW';
alter type public.asset_type add value if not exists 'LOCALIZED_EDIT_OUTPUT';

create table public.localized_image_edit_jobs (
  id uuid primary key,
  idempotency_key text not null unique,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  project_id uuid not null references public.creative_projects(id) on delete cascade,
  working_document_id uuid not null references public.editable_creative_documents(id) on delete restrict,
  source_asset_id uuid not null references public.assets(id) on delete restrict,
  mask_asset_id uuid references public.assets(id) on delete restrict,
  raw_output_asset_id uuid references public.assets(id) on delete restrict,
  controlled_output_asset_id uuid references public.assets(id) on delete restrict,
  status text not null check (status in ('DRAFT','RESERVED','PROCESSING','COMPLETED','FAILED','REVERSED')),
  instruction text not null check (char_length(instruction) between 3 and 500),
  provider text,
  model text,
  source_checksum text not null check (source_checksum ~ '^[0-9a-f]{64}$'),
  mask_checksum text,
  qa jsonb not null default '{}'::jsonb,
  credit_reservation_key text,
  parent_image_version_id uuid references public.creative_versions(id) on delete set null,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz
);

create index localized_image_edit_jobs_project_idx
  on public.localized_image_edit_jobs(project_id, created_at desc);
create trigger localized_image_edit_jobs_set_updated_at
before update on public.localized_image_edit_jobs
for each row execute function public.set_updated_at();
alter table public.localized_image_edit_jobs enable row level security;
create policy localized_image_edit_jobs_select_member
on public.localized_image_edit_jobs for select
using (public.is_workspace_member(workspace_id));
