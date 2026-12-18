-- Unified AI Media Generation, Cost Tracking & Image Edit Version History
-- Supports:
--   Phase 1: Image Generation (Qwen Cloud, OpenRouter, RunPod)
--   Phase 2: Image Editing (RunPod, Ideogram, Google Gemini Nano Banana) + immutable versions
--   Phase 3: Video Generation (Google Veo 3.1, RunPod MiniMax/Wan/Seedance)
--   Phase 4: Customer usage, actual provider cost tracking, and admin analytics

create table if not exists public.ai_media_generations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid references public.brands(id) on delete set null,
  user_id uuid not null,
  generation_type text not null check (
    generation_type in ('IMAGE_GENERATION', 'IMAGE_EDIT', 'VIDEO_I2V', 'VIDEO_T2V')
  ),
  provider text not null check (
    provider in ('qwen-cloud', 'openrouter', 'runpod', 'ideogram', 'google', 'google-veo')
  ),
  model_key text not null,
  provider_model_id text not null,
  requested_provider text check (
    requested_provider is null or requested_provider in ('qwen-cloud', 'openrouter', 'runpod', 'ideogram', 'google', 'google-veo')
  ),
  fallback_used boolean not null default false,
  fallback_reason text,
  status text not null default 'QUEUED' check (
    status in ('QUEUED', 'PROCESSING', 'SUCCEEDED', 'FAILED', 'CANCELLED')
  ),
  progress_percent smallint not null default 0 check (progress_percent between 0 and 100),
  prompt text not null,
  optimized_prompt text,
  aspect_ratio text,
  quality text,
  resolution text,
  width integer,
  height integer,
  duration_seconds integer,
  retry_count integer not null default 0 check (retry_count >= 0),
  provider_request_id text,
  provider_job_id text,
  source_asset_id uuid references public.assets(id) on delete set null,
  output_asset_id uuid references public.assets(id) on delete set null,
  actual_provider_cost_usd numeric(12, 6) not null default 0 check (actual_provider_cost_usd >= 0),
  estimated_provider_cost_usd numeric(12, 6) not null default 0 check (estimated_provider_cost_usd >= 0),
  cost_currency text not null default 'USD',
  cost_is_final boolean not null default false,
  credits_charged integer not null default 0 check (credits_charged >= 0),
  credits_refunded integer not null default 0 check (credits_refunded >= 0),
  credit_reservation_key text unique,
  idempotency_key text unique,
  latency_ms integer check (latency_ms is null or latency_ms >= 0),
  error_code text,
  error_message text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists idx_ai_media_generations_workspace_created
  on public.ai_media_generations (workspace_id, created_at desc);

create index if not exists idx_ai_media_generations_user_created
  on public.ai_media_generations (user_id, created_at desc);

create index if not exists idx_ai_media_generations_provider_model_created
  on public.ai_media_generations (provider, model_key, created_at desc);

create index if not exists idx_ai_media_generations_type_status
  on public.ai_media_generations (generation_type, status, created_at desc);

create index if not exists idx_ai_media_generations_provider_job
  on public.ai_media_generations (provider, provider_job_id)
  where provider_job_id is not null;

-- Immutable version history for image editing (never overwrites original asset)
create table if not exists public.ai_image_edit_versions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid references public.brands(id) on delete set null,
  root_asset_id uuid not null references public.assets(id) on delete cascade,
  parent_version_id uuid references public.ai_image_edit_versions(id) on delete set null,
  version_number integer not null check (version_number >= 0),
  asset_id uuid not null references public.assets(id) on delete cascade,
  generation_id uuid references public.ai_media_generations(id) on delete set null,
  edit_instruction text,
  provider text,
  model_key text,
  is_original boolean not null default false,
  is_current boolean not null default false,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  unique (root_asset_id, version_number)
);

create index if not exists idx_ai_image_edit_versions_workspace_root
  on public.ai_image_edit_versions (workspace_id, root_asset_id, version_number desc);

create index if not exists idx_ai_image_edit_versions_current
  on public.ai_image_edit_versions (root_asset_id)
  where is_current = true;

-- Trigger to keep updated_at fresh on ai_media_generations
create or replace function public.touch_ai_media_generations_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_ai_media_generations_updated_at on public.ai_media_generations;
create trigger trg_ai_media_generations_updated_at
  before update on public.ai_media_generations
  for each row
  execute function public.touch_ai_media_generations_updated_at();

-- Row Level Security
alter table public.ai_media_generations enable row level security;
alter table public.ai_image_edit_versions enable row level security;

drop policy if exists ai_media_generations_member_select on public.ai_media_generations;
create policy ai_media_generations_member_select
  on public.ai_media_generations
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.workspace_members wm
      where wm.workspace_id = ai_media_generations.workspace_id
        and wm.user_id = auth.uid()
    )
  );

drop policy if exists ai_image_edit_versions_member_select on public.ai_image_edit_versions;
create policy ai_image_edit_versions_member_select
  on public.ai_image_edit_versions
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.workspace_members wm
      where wm.workspace_id = ai_image_edit_versions.workspace_id
        and wm.user_id = auth.uid()
    )
  );
