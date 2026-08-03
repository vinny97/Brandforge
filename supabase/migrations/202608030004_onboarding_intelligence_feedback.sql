create table public.brand_fingerprints (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  fingerprint_type text not null check (fingerprint_type in ('BUSINESS', 'VISUAL', 'VOICE', 'PERFORMANCE')),
  version integer not null default 1 check (version > 0),
  status text not null default 'PROVISIONAL' check (status in ('PROVISIONAL', 'CONFIRMED', 'UPDATED')),
  data jsonb not null check (jsonb_typeof(data) = 'object'),
  confidence numeric(4,3) not null default 0 check (confidence between 0 and 1),
  source_evidence_ids uuid[] not null default '{}',
  approved_at timestamptz,
  approved_by_user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(brand_id, fingerprint_type, version)
);
create index brand_fingerprints_brand_type_idx on public.brand_fingerprints(brand_id, fingerprint_type, updated_at desc);
create trigger brand_fingerprints_set_updated_at before update on public.brand_fingerprints for each row execute function public.set_updated_at();

create table public.extracted_decisions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  decision_type text not null,
  value_json jsonb not null,
  confidence numeric(4,3) not null check (confidence between 0 and 1),
  reasoning text not null,
  source_ids uuid[] not null default '{}',
  alternatives jsonb not null default '[]'::jsonb,
  method text not null check (method in ('deterministic', 'llm', 'vision', 'customer')),
  created_at timestamptz not null default now()
);
create index extracted_decisions_brand_type_idx on public.extracted_decisions(brand_id, decision_type, created_at desc);

create table public.asset_discovery_scores (
  id uuid primary key default gen_random_uuid(),
  research_asset_id uuid not null unique references public.business_research_assets(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  classification text not null check (classification in ('PREFERRED_CANDIDATE', 'APPROVED_CANDIDATE', 'REVIEW_REQUIRED', 'DECORATIVE_ONLY', 'LOW_RESOLUTION', 'PLACEHOLDER', 'DUPLICATE', 'EXCLUDED')),
  score jsonb not null check (jsonb_typeof(score) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index asset_discovery_scores_brand_class_idx on public.asset_discovery_scores(brand_id, classification, updated_at desc);
create trigger asset_discovery_scores_set_updated_at before update on public.asset_discovery_scores for each row execute function public.set_updated_at();

create table public.content_feedback_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  preview_item_id uuid references public.onboarding_preview_items(id) on delete set null,
  content_item_id uuid references public.social_posts(id) on delete set null,
  action text not null check (action in ('approved', 'rejected', 'edited', 'regenerated', 'scheduled', 'dismissed')),
  before_value jsonb,
  after_value jsonb,
  reason text,
  created_by_user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index content_feedback_events_brand_item_idx on public.content_feedback_events(brand_id, preview_item_id, created_at desc);

create table public.onboarding_analytics_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid references public.brands(id) on delete set null,
  event_name text not null check (event_name in ('onboarding_started','website_scan_started','website_metadata_found','logo_found','brand_profile_created','asset_candidates_found','content_plan_created','preview_generation_started','preview_ready','preview_post_viewed','preview_post_approved','preview_post_rejected','locked_post_viewed','upgrade_cta_viewed','upgrade_cta_clicked','checkout_started','checkout_completed','content_unlocked','deep_scan_completed','brand_profile_confirmed','first_post_scheduled')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index onboarding_analytics_events_workspace_name_idx on public.onboarding_analytics_events(workspace_id, event_name, created_at desc);

-- RLS confirms a member can write to a workspace. These guards also ensure a
-- member of two workspaces cannot attach one workspace's brand to the other.
create trigger brand_fingerprints_tenant_guard
before insert or update on public.brand_fingerprints
for each row execute function public.enforce_workspace_brand_tenant();

create trigger extracted_decisions_tenant_guard
before insert or update on public.extracted_decisions
for each row execute function public.enforce_workspace_brand_tenant();

create trigger asset_discovery_scores_tenant_guard
before insert or update on public.asset_discovery_scores
for each row execute function public.enforce_workspace_brand_tenant();

create trigger content_feedback_events_tenant_guard
before insert or update on public.content_feedback_events
for each row execute function public.enforce_workspace_brand_tenant();

create trigger onboarding_analytics_events_tenant_guard
before insert or update on public.onboarding_analytics_events
for each row execute function public.enforce_workspace_brand_tenant();

alter table public.brand_fingerprints enable row level security;
alter table public.extracted_decisions enable row level security;
alter table public.asset_discovery_scores enable row level security;
alter table public.content_feedback_events enable row level security;
alter table public.onboarding_analytics_events enable row level security;
do $$ declare table_name text; begin
  foreach table_name in array array['brand_fingerprints','extracted_decisions','asset_discovery_scores','content_feedback_events','onboarding_analytics_events'] loop
    execute format('create policy %I_select_member on public.%I for select using (public.is_workspace_member(workspace_id))', table_name, table_name);
    execute format('create policy %I_write_editor on public.%I for all using (public.has_workspace_role(workspace_id, array[''OWNER'',''ADMIN'',''EDITOR'']::public.workspace_role[])) with check (public.has_workspace_role(workspace_id, array[''OWNER'',''ADMIN'',''EDITOR'']::public.workspace_role[]))', table_name, table_name);
  end loop;
end $$;
