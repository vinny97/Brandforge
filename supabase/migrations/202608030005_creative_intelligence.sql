-- Instagram Creative Intelligence: collect public ad metadata, turn it into
-- safe reusable patterns, then match abstractions (never source assets) to a brand.

alter type public.generation_job_type add value if not exists 'COLLECT_META_ADS';
alter type public.generation_job_type add value if not exists 'ANALYZE_DISCOVERED_CREATIVE';
alter type public.generation_job_type add value if not exists 'PROPOSE_CREATIVE_PATTERN';
alter type public.generation_job_type add value if not exists 'MATCH_PATTERNS_TO_BRAND';

create table public.creative_sources (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  source_type text not null check (source_type in ('META_COMPETITOR','META_KEYWORD')),
  label text not null check (char_length(label) between 2 and 120),
  competitor_name text,
  competitor_instagram_handle text,
  competitor_page_url text,
  keyword text,
  country_code text check (country_code is null or country_code ~ '^[A-Z]{2}$'),
  is_active boolean not null default true,
  last_refreshed_at timestamptz,
  last_refresh_status text check (last_refresh_status is null or last_refresh_status in ('QUEUED','RUNNING','SUCCEEDED','FAILED')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (source_type = 'META_COMPETITOR' and coalesce(competitor_name, competitor_instagram_handle, competitor_page_url) is not null)
    or (source_type = 'META_KEYWORD' and keyword is not null)
  )
);
create index creative_sources_brand_idx on public.creative_sources(brand_id, is_active, updated_at desc);
create trigger creative_sources_set_updated_at before update on public.creative_sources for each row execute function public.set_updated_at();

create table public.discovered_creatives (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  source_id uuid not null references public.creative_sources(id) on delete cascade,
  external_provider text not null default 'APIFY' check (external_provider in ('APIFY')),
  external_ad_id text,
  advertiser_name text,
  advertiser_page_name text,
  advertiser_page_url text,
  source_url text not null,
  destination_url text,
  country_code text,
  platforms text[] not null default '{}',
  media_type text not null default 'UNKNOWN' check (media_type in ('IMAGE','VIDEO','CAROUSEL','UNKNOWN')),
  media_urls text[] not null default '{}',
  body_text text,
  headline text,
  cta text,
  start_date timestamptz,
  end_date timestamptz,
  is_active boolean,
  raw_payload jsonb not null default '{}'::jsonb,
  fetch_status text not null default 'DISCOVERED' check (fetch_status in ('DISCOVERED','ANALYZED','FAILED')),
  dedupe_hash text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(source_id, dedupe_hash)
);
create index discovered_creatives_source_idx on public.discovered_creatives(source_id, created_at desc);
create index discovered_creatives_status_idx on public.discovered_creatives(fetch_status, created_at);
create trigger discovered_creatives_set_updated_at before update on public.discovered_creatives for each row execute function public.set_updated_at();

create table public.creative_analyses (
  id uuid primary key default gen_random_uuid(),
  discovered_creative_id uuid not null unique references public.discovered_creatives(id) on delete cascade,
  platform text not null default 'INSTAGRAM' check (platform = 'INSTAGRAM'),
  format text not null default 'UNKNOWN' check (format in ('STATIC','CAROUSEL','UNKNOWN')),
  objective text not null default 'UNKNOWN' check (objective in ('AWARENESS','ENGAGEMENT','EDUCATION','LEAD_GEN','CONVERSION','PROMOTION','SOCIAL_PROOF','UNKNOWN')),
  awareness_stage text not null default 'UNKNOWN' check (awareness_stage in ('UNAWARE','PROBLEM_AWARE','SOLUTION_AWARE','PRODUCT_AWARE','MOST_AWARE','UNKNOWN')),
  hook_type text,
  hook_formula text,
  pain_point text,
  desired_outcome text,
  proof_mechanism text,
  cta_style text,
  visual_style text[] not null default '{}',
  layout_style text[] not null default '{}',
  text_density text not null default 'MEDIUM' check (text_density in ('LOW','MEDIUM','HIGH')),
  image_role text[] not null default '{}',
  likely_slide_count smallint,
  primary_angle text,
  secondary_angles text[] not null default '{}',
  suitable_business_types text[] not null default '{}',
  required_asset_types text[] not null default '{}',
  originality_risk_score numeric(4,3) not null default 0 check (originality_risk_score between 0 and 1),
  confidence_score numeric(4,3) not null default 0 check (confidence_score between 0 and 1),
  analysis_version integer not null default 1,
  created_at timestamptz not null default now()
);

create table public.creative_patterns (
  id uuid primary key default gen_random_uuid(),
  platform text not null default 'INSTAGRAM' check (platform = 'INSTAGRAM'),
  format text not null check (format in ('STATIC','CAROUSEL')),
  name text not null check (char_length(name) between 2 and 120),
  description text not null,
  hook_formula text not null,
  narrative_structure text[] not null default '{}',
  copy_structure text[] not null default '{}',
  visual_structure text[] not null default '{}',
  objective text not null,
  awareness_stage text not null,
  business_types text[] not null default '{}',
  use_cases text[] not null default '{}',
  required_assets text[] not null default '{}',
  source_creative_ids uuid[] not null default '{}',
  quality_score numeric(4,3) not null default 0 check (quality_score between 0 and 1),
  originality_guidelines text[] not null default '{}',
  forbidden_reuse_rules text[] not null default '{}',
  status text not null default 'PROPOSED' check (status in ('PROPOSED','APPROVED','REJECTED','ARCHIVED')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index creative_patterns_library_idx on public.creative_patterns(status, platform, format, quality_score desc);
create trigger creative_patterns_set_updated_at before update on public.creative_patterns for each row execute function public.set_updated_at();

create table public.pattern_matches (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  creative_pattern_id uuid not null references public.creative_patterns(id) on delete cascade,
  match_score numeric(5,2) not null check (match_score between 0 and 100),
  business_type_score numeric(5,2) not null default 0,
  asset_score numeric(5,2) not null default 0,
  objective_score numeric(5,2) not null default 0,
  visual_fit_score numeric(5,2) not null default 0,
  novelty_score numeric(5,2) not null default 0,
  confidence_score numeric(5,2) not null default 0,
  reasons text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(brand_id, creative_pattern_id)
);
create index pattern_matches_brand_rank_idx on public.pattern_matches(brand_id, match_score desc);
create trigger pattern_matches_set_updated_at before update on public.pattern_matches for each row execute function public.set_updated_at();

create table public.creative_pattern_usages (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  creative_pattern_id uuid not null references public.creative_patterns(id) on delete cascade,
  project_id uuid references public.creative_projects(id) on delete set null,
  outcome text,
  created_at timestamptz not null default now()
);
create index creative_pattern_usages_brand_idx on public.creative_pattern_usages(brand_id, created_at desc);

create table public.originality_checks (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  creative_pattern_id uuid references public.creative_patterns(id) on delete set null,
  project_id uuid references public.creative_projects(id) on delete set null,
  source_creative_id uuid references public.discovered_creatives(id) on delete set null,
  copy_similarity_score numeric(4,3) not null default 0 check (copy_similarity_score between 0 and 1),
  visual_similarity_score numeric(4,3) not null default 0 check (visual_similarity_score between 0 and 1),
  reused_source_assets boolean not null default false,
  passed boolean not null default false,
  notes text[] not null default '{}',
  reviewed_by_user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index originality_checks_project_idx on public.originality_checks(project_id, created_at desc);

alter table public.workspace_settings
  add column if not exists creative_pattern_autopilot_enabled boolean not null default false,
  add column if not exists creative_pattern_preferences jsonb not null default '{}'::jsonb;

alter table public.quick_create_proposals
  drop constraint if exists quick_create_proposals_source_check;
alter table public.quick_create_proposals
  add constraint quick_create_proposals_source_check check (
    source in ('HEADER','HOME','CALENDAR','POSTS','IDEAS','CAMPAIGN','OPPORTUNITY','CREATIVE_PATTERN')
  );
alter table public.quick_create_proposals
  add column if not exists creative_pattern_id uuid references public.creative_patterns(id) on delete set null;

-- Editor-facing source rows and system-ingested rows both carry a workspace
-- and brand. Keep every relationship scoped to that same tenant, including
-- optional project/source references used for learning and originality checks.
create or replace function public.creative_intelligence_source_tenant_check()
returns trigger language plpgsql set search_path = public as $$
begin
  if not exists (
    select 1 from public.brands brand
    where brand.id = new.brand_id and brand.workspace_id = new.workspace_id
  ) then
    raise exception 'creative_intelligence_brand_tenant_mismatch';
  end if;
  if tg_table_name = 'discovered_creatives' and not exists (
    select 1 from public.creative_sources source
    where source.id = new.source_id
      and source.workspace_id = new.workspace_id
      and source.brand_id = new.brand_id
  ) then
    raise exception 'discovered_creative_source_tenant_mismatch';
  end if;
  return new;
end;
$$;

create or replace function public.creative_intelligence_usage_tenant_check()
returns trigger language plpgsql set search_path = public as $$
begin
  if not exists (
    select 1 from public.brands brand
    where brand.id = new.brand_id and brand.workspace_id = new.workspace_id
  ) then
    raise exception 'creative_intelligence_brand_tenant_mismatch';
  end if;
  if new.project_id is not null and not exists (
    select 1 from public.creative_projects project
    where project.id = new.project_id
      and project.workspace_id = new.workspace_id
      and project.brand_id = new.brand_id
  ) then
    raise exception 'creative_intelligence_project_tenant_mismatch';
  end if;
  if tg_table_name = 'originality_checks'
    and new.source_creative_id is not null
    and not exists (
      select 1 from public.discovered_creatives creative
      where creative.id = new.source_creative_id
        and creative.workspace_id = new.workspace_id
        and creative.brand_id = new.brand_id
    ) then
    raise exception 'originality_check_source_tenant_mismatch';
  end if;
  return new;
end;
$$;

create trigger creative_sources_tenant_guard
before insert or update on public.creative_sources
for each row execute function public.creative_intelligence_source_tenant_check();

create trigger discovered_creatives_tenant_guard
before insert or update on public.discovered_creatives
for each row execute function public.creative_intelligence_source_tenant_check();

create trigger pattern_matches_tenant_guard
before insert or update on public.pattern_matches
for each row execute function public.enforce_workspace_brand_tenant();

create trigger creative_pattern_usages_tenant_guard
before insert or update on public.creative_pattern_usages
for each row execute function public.creative_intelligence_usage_tenant_check();

create trigger originality_checks_tenant_guard
before insert or update on public.originality_checks
for each row execute function public.creative_intelligence_usage_tenant_check();

alter table public.creative_sources enable row level security;
alter table public.discovered_creatives enable row level security;
alter table public.creative_analyses enable row level security;
alter table public.creative_patterns enable row level security;
alter table public.pattern_matches enable row level security;
alter table public.creative_pattern_usages enable row level security;
alter table public.originality_checks enable row level security;

create policy creative_sources_member on public.creative_sources for select using (public.is_workspace_member(workspace_id));
create policy creative_sources_editor on public.creative_sources for all using (public.has_workspace_role(workspace_id, array['OWNER','ADMIN','EDITOR']::public.workspace_role[])) with check (public.has_workspace_role(workspace_id, array['OWNER','ADMIN','EDITOR']::public.workspace_role[]));
create policy discovered_creatives_member on public.discovered_creatives for select using (public.is_workspace_member(workspace_id));
create policy creative_analyses_member on public.creative_analyses for select using (exists (select 1 from public.discovered_creatives d where d.id = discovered_creative_id and public.is_workspace_member(d.workspace_id)));
create policy creative_patterns_approved_member on public.creative_patterns for select using (status = 'APPROVED');
create policy pattern_matches_member on public.pattern_matches for select using (public.is_workspace_member(workspace_id));
create policy creative_pattern_usages_member on public.creative_pattern_usages for select using (public.is_workspace_member(workspace_id));
create policy originality_checks_member on public.originality_checks for select using (public.is_workspace_member(workspace_id));
