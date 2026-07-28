alter type public.asset_type add value if not exists 'GENERATED_VIDEO';
alter type public.asset_type add value if not exists 'FINAL_VIDEO';

alter table public.assets drop constraint if exists assets_mime_type_check;
alter table public.assets add constraint assets_mime_type_check check (
  mime_type in (
    'image/png', 'image/jpeg', 'image/webp', 'image/svg+xml', 'video/mp4'
  )
);

update storage.buckets
set
  file_size_limit = 104857600,
  allowed_mime_types = array[
    'image/png', 'image/jpeg', 'image/webp', 'image/svg+xml', 'video/mp4'
  ]
where id = 'brandforge-assets';

create table public.ai_video_jobs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  project_id uuid references public.creative_projects(id) on delete set null,
  source_asset_id uuid references public.assets(id) on delete set null,
  output_asset_id uuid references public.assets(id) on delete set null,
  provider text not null check (provider = 'RUNWAY'),
  quality_tier text not null check (quality_tier in ('STANDARD','BETTER')),
  product_type text not null check (product_type in ('CLIP','REEL')),
  provider_model text not null,
  provider_task_id text unique,
  source_image_url text not null,
  prompt_text text not null,
  duration_seconds smallint not null check (duration_seconds between 2 and 10),
  ratio text not null default '720:1280',
  estimated_provider_cost numeric,
  credit_reservation_key text not null unique,
  status text not null default 'QUEUED' check (status in ('QUEUED','SUBMITTING','PROCESSING','FINALIZING','SUCCEEDED','FAILED','MODERATED')),
  output_metadata jsonb not null default '{}'::jsonb,
  safe_failure_code text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create trigger ai_video_jobs_set_updated_at before update on public.ai_video_jobs for each row execute function public.set_updated_at();
create index ai_video_jobs_workspace_status_idx on public.ai_video_jobs(workspace_id, status, created_at desc);
create index ai_video_jobs_brand_created_idx on public.ai_video_jobs(brand_id, created_at desc);
alter table public.ai_video_jobs enable row level security;
create policy ai_video_jobs_select_member on public.ai_video_jobs for select using (public.is_workspace_member(workspace_id));
create policy ai_video_jobs_write_editor on public.ai_video_jobs for all using (public.has_workspace_role(workspace_id,array['OWNER','ADMIN','EDITOR']::public.workspace_role[])) with check (public.has_workspace_role(workspace_id,array['OWNER','ADMIN','EDITOR']::public.workspace_role[]));
