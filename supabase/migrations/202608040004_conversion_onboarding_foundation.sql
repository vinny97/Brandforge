-- Conversion-focused onboarding foundation:
-- anonymous pre-signup sessions, planned concepts, preference columns.

create extension if not exists pgcrypto;

create table if not exists public.anonymous_onboarding_sessions (
  id uuid primary key default gen_random_uuid(),
  normalized_domain text not null,
  website_url text not null,
  quick_scan_status text not null default 'QUEUED'
    check (quick_scan_status in ('QUEUED', 'RUNNING', 'COMPLETED', 'FAILED')),
  detected_business_name text,
  detected_category text,
  detected_description text,
  detected_logo_url text,
  detected_colours text[] not null default '{}',
  temporary_data jsonb not null default '{}'::jsonb,
  client_fingerprint text,
  created_ip_hash text,
  -- Avoid gen_random_bytes when pgcrypto is not on public search_path.
  claim_token text not null unique default replace(
    gen_random_uuid()::text || gen_random_uuid()::text,
    '-',
    ''
  ),
  claimed_by_user_id uuid references auth.users(id) on delete set null,
  claimed_workspace_id uuid references public.workspaces(id) on delete set null,
  claimed_brand_id uuid references public.brands(id) on delete set null,
  claimed_at timestamptz,
  error_message text,
  expires_at timestamptz not null default (now() + interval '7 days'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists anonymous_onboarding_sessions_domain_created_idx
  on public.anonymous_onboarding_sessions(normalized_domain, created_at desc);
create index if not exists anonymous_onboarding_sessions_claim_token_idx
  on public.anonymous_onboarding_sessions(claim_token)
  where claimed_at is null;
create index if not exists anonymous_onboarding_sessions_expires_idx
  on public.anonymous_onboarding_sessions(expires_at)
  where claimed_at is null;

create trigger anonymous_onboarding_sessions_set_updated_at
  before update on public.anonymous_onboarding_sessions
  for each row execute function public.set_updated_at();

-- No public RLS read of sessions by anon JWT; only service role via API.
alter table public.anonymous_onboarding_sessions enable row level security;

create table if not exists public.onboarding_planned_concepts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  batch_id uuid references public.onboarding_preview_batches(id) on delete set null,
  title text not null,
  hook text not null,
  objective text not null,
  category text not null,
  recommended_platforms text[] not null default '{INSTAGRAM}',
  recommended_format text not null default 'IMAGE',
  product_or_service text,
  content_category text,
  suggested_day smallint,
  creative_pattern text,
  visual_direction text,
  required_assets text[] not null default '{}',
  status text not null default 'PLANNED'
    check (status in ('PLANNED', 'SELECTED_FOR_RENDER', 'RENDERED', 'DISCARDED', 'SCHEDULED')),
  score numeric(6,3),
  is_premium_render boolean not null default false,
  preview_item_id uuid references public.onboarding_preview_items(id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists onboarding_planned_concepts_brand_status_idx
  on public.onboarding_planned_concepts(brand_id, status, score desc nulls last);
create index if not exists onboarding_planned_concepts_workspace_idx
  on public.onboarding_planned_concepts(workspace_id, created_at desc);

create trigger onboarding_planned_concepts_set_updated_at
  before update on public.onboarding_planned_concepts
  for each row execute function public.set_updated_at();

alter table public.onboarding_planned_concepts enable row level security;
create policy onboarding_planned_concepts_select_member
  on public.onboarding_planned_concepts for select
  using (public.is_workspace_member(workspace_id));
create policy onboarding_planned_concepts_write_editor
  on public.onboarding_planned_concepts for all
  using (public.has_workspace_role(workspace_id, array['OWNER','ADMIN','EDITOR']::public.workspace_role[]))
  with check (public.has_workspace_role(workspace_id, array['OWNER','ADMIN','EDITOR']::public.workspace_role[]));

-- Preferences captured during conversion onboarding (nullable until asked).
alter table public.workspace_onboarding
  add column if not exists posting_frequency_preference text
    check (
      posting_frequency_preference is null
      or posting_frequency_preference in (
        'TWICE_WEEKLY',
        'THREE_WEEKLY',
        'FIVE_WEEKLY',
        'DAILY',
        'UNDECIDED'
      )
    ),
  add column if not exists content_priority_preferences text[] not null default '{}',
  add column if not exists approval_preference text
    check (
      approval_preference is null
      or approval_preference in (
        'REVIEW_EVERYTHING',
        'AUTO_APPROVED_TYPES',
        'FULL_AUTOPILOT_LATER'
      )
    ),
  add column if not exists visual_preference text
    check (
      visual_preference is null
      or visual_preference in (
        'REAL_PHOTOS',
        'WEBSITE_ASSETS',
        'MIXED_TEMPLATES',
        'AI_WHEN_HELPFUL'
      )
    ),
  add column if not exists anonymous_session_id uuid
    references public.anonymous_onboarding_sessions(id) on delete set null;
