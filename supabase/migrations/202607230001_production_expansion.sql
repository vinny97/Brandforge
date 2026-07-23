-- BrandForge production expansion.
-- Additive upgrade for the 20260722 MVP schema. Existing projects and posts remain valid.

alter table public.profiles
  add column if not exists timezone text not null default 'Europe/London',
  add column if not exists locale text not null default 'en-GB';

alter table public.workspaces
  add column if not exists onboarding_status text not null default 'DRAFT',
  add column if not exists default_timezone text not null default 'Europe/London',
  add column if not exists default_locale text not null default 'en-GB';

alter table public.workspace_members
  add column if not exists invited_by_user_id uuid references auth.users(id) on delete set null,
  add column if not exists status text not null default 'ACTIVE'
    check (status in ('INVITED','ACTIVE','SUSPENDED'));

alter table public.brands
  add column if not exists long_description text,
  add column if not exists value_proposition text,
  add column if not exists default_language text not null default 'en',
  add column if not exists default_locale text not null default 'en-GB',
  add column if not exists brand_voice_summary text,
  add column if not exists heading_font text,
  add column if not exists body_font text,
  add column if not exists analysis_status text not null default 'NOT_STARTED',
  add column if not exists last_analysed_at timestamptz,
  add column if not exists confirmed_at timestamptz;

alter table public.assets
  add column if not exists label text,
  add column if not exists duration_ms integer check (duration_ms is null or duration_ms >= 0),
  add column if not exists dominant_colours text[] not null default '{}',
  add column if not exists updated_at timestamptz not null default now();

alter table public.products_services
  add column if not exists short_description text,
  add column if not exists sku text,
  add column if not exists benefits text[] not null default '{}',
  add column if not exists features text[] not null default '{}',
  add column if not exists approved_claims text[] not null default '{}',
  add column if not exists prohibited_claims text[] not null default '{}',
  add column if not exists source_id uuid,
  add column if not exists provenance text not null default 'MANUAL'
    check (provenance in ('INFERRED','CONFIRMED','LEARNED','MANUAL'));

alter table public.creative_projects
  add column if not exists campaign_id uuid,
  add column if not exists content_pillar_id uuid,
  add column if not exists creative_type text not null default 'IMAGE_POST'
    check (creative_type in ('IMAGE_POST','STORY','CAROUSEL','SHORT_REEL','ANIMATED_STORY','TEXT_POST')),
  add column if not exists platform text not null default 'INSTAGRAM'
    check (platform in ('INSTAGRAM','FACEBOOK','LINKEDIN','TIKTOK')),
  add column if not exists current_version_id uuid,
  add column if not exists approved_by_user_id uuid references auth.users(id) on delete set null,
  add column if not exists scheduled_at timestamptz,
  add column if not exists published_at timestamptz,
  add column if not exists archived_at timestamptz,
  add column if not exists content_fingerprint text;

alter table public.creative_versions
  add column if not exists parent_version_id uuid references public.creative_versions(id) on delete set null,
  add column if not exists alt_text text,
  add column if not exists recipe_key text,
  add column if not exists source_asset_ids uuid[] not null default '{}',
  add column if not exists output_asset_ids uuid[] not null default '{}',
  add column if not exists negative_constraints text[] not null default '{}',
  add column if not exists prompt_template_version text,
  add column if not exists prompt_hash text,
  add column if not exists output_schema_version text;

alter table public.generation_jobs
  add column if not exists brand_id uuid references public.brands(id) on delete cascade,
  add column if not exists campaign_id uuid,
  add column if not exists priority smallint not null default 100,
  add column if not exists input_payload jsonb not null default '{}'::jsonb,
  add column if not exists output_payload jsonb not null default '{}'::jsonb,
  add column if not exists locked_at timestamptz,
  add column if not exists lock_expires_at timestamptz,
  add column if not exists locked_by text,
  add column if not exists next_attempt_at timestamptz not null default now(),
  add column if not exists heartbeat_at timestamptz;

alter table public.workspace_settings
  add column if not exists mode text not null default 'SUGGEST'
    check (mode in ('OFF','SUGGEST','REVIEW_REQUIRED','TRUSTED_AUTOPILOT')),
  add column if not exists preferred_times time[] not null default array['09:00'::time],
  add column if not exists enabled_platforms text[] not null default array['INSTAGRAM'],
  add column if not exists content_pillar_balance jsonb not null default '{}'::jsonb,
  add column if not exists promotion_frequency smallint not null default 1,
  add column if not exists minimum_quality_score smallint not null default 80
    check (minimum_quality_score between 0 and 100),
  add column if not exists excluded_dates date[] not null default '{}',
  add column if not exists is_paused boolean not null default false,
  add column if not exists skip_until date;

create table if not exists public.brand_sources (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  source_type text not null check (source_type in (
    'WEBSITE_PAGE','USER_INPUT','SOCIAL_PROFILE','SOCIAL_POST','UPLOADED_DOCUMENT',
    'UPLOADED_IMAGE','PRODUCT_PAGE','REVIEW','COMPETITOR_PAGE','MANUAL_NOTE'
  )),
  source_url text,
  source_asset_id uuid references public.assets(id) on delete set null,
  source_title text,
  extracted_text text,
  content_hash text not null,
  fetched_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (brand_id, source_type, content_hash)
);

create table if not exists public.brand_facts (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  fact_type text not null,
  key text not null,
  value_text text,
  value_json jsonb,
  confidence numeric(4,3) not null default 0.5 check (confidence between 0 and 1),
  approval_status text not null default 'INFERRED'
    check (approval_status in ('INFERRED','CONFIRMED','REJECTED','SUPERSEDED')),
  source_ids uuid[] not null default '{}',
  origin text not null default 'INFERRED'
    check (origin in ('INFERRED','CONFIRMED','LEARNED','MANUAL')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (brand_id, fact_type, key)
);

create table if not exists public.brand_audiences (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  name text not null,
  description text,
  pains text[] not null default '{}',
  desires text[] not null default '{}',
  objections text[] not null default '{}',
  demographics jsonb not null default '{}'::jsonb,
  priority smallint not null default 50,
  provenance text not null default 'INFERRED'
    check (provenance in ('INFERRED','CONFIRMED','LEARNED','MANUAL')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.brand_proof_points (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  proof_type text not null,
  value text not null,
  source_id uuid references public.brand_sources(id) on delete set null,
  approval_status text not null default 'INFERRED'
    check (approval_status in ('INFERRED','CONFIRMED','REJECTED','SUPERSEDED')),
  confidence numeric(4,3) not null default 0.5 check (confidence between 0 and 1),
  provenance text not null default 'INFERRED'
    check (provenance in ('INFERRED','CONFIRMED','LEARNED','MANUAL')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.brand_content_pillars (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  name text not null,
  description text,
  target_percentage smallint not null default 20 check (target_percentage between 0 and 100),
  objectives text[] not null default '{}',
  example_topics text[] not null default '{}',
  prohibited_topics text[] not null default '{}',
  provenance text not null default 'INFERRED'
    check (provenance in ('INFERRED','CONFIRMED','LEARNED','MANUAL')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (brand_id, name)
);

create table if not exists public.brand_guidelines (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  guideline_type text not null check (guideline_type in (
    'VOICE','VISUAL','COPY','CLAIM','CTA','PLATFORM','LEGAL','CONTENT','PROHIBITED','REQUIRED'
  )),
  instruction text not null,
  priority smallint not null default 50 check (priority between 0 and 100),
  source text not null default 'USER',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.brand_preferences (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  preference_type text not null,
  key text not null,
  value jsonb not null,
  confidence numeric(4,3) not null default 0.25 check (confidence between 0 and 1),
  evidence_count integer not null default 1 check (evidence_count >= 0),
  status text not null default 'TENTATIVE'
    check (status in ('TENTATIVE','CONFIRMED','REJECTED')),
  last_observed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (brand_id, preference_type, key)
);

create table if not exists public.brand_learning_events (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  project_id uuid references public.creative_projects(id) on delete set null,
  creative_version_id uuid references public.creative_versions(id) on delete set null,
  event_type text not null check (event_type in (
    'APPROVED','REJECTED','EDITED','REGENERATED','DOWNLOADED','SCHEDULED',
    'PUBLISHED','ARCHIVED','PERFORMANCE_RECORDED'
  )),
  before_value jsonb,
  after_value jsonb,
  reason text,
  metadata jsonb not null default '{}'::jsonb,
  created_by_user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.competitors (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  name text not null,
  website_url text,
  social_urls text[] not null default '{}',
  notes text,
  active boolean not null default true,
  last_analysed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.content_ideas (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  title text not null,
  hook text,
  description text,
  content_pillar_id uuid references public.brand_content_pillars(id) on delete set null,
  objective text,
  suggested_format text,
  recipe_key text,
  source_reason text,
  expected_assets text[] not null default '{}',
  freshness_score numeric(5,2) not null default 50,
  status text not null default 'SUGGESTED'
    check (status in ('SUGGESTED','SELECTED','USED','DISMISSED','ARCHIVED')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.campaigns (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  name text not null,
  objective text not null,
  description text,
  offer text,
  audience_id uuid references public.brand_audiences(id) on delete set null,
  start_date date,
  end_date date,
  platforms text[] not null default '{}',
  strategy jsonb not null default '{}'::jsonb,
  status text not null default 'DRAFT' check (status in (
    'DRAFT','PLANNING','GENERATING','REVIEW','APPROVED','ACTIVE','COMPLETED',
    'PAUSED','FAILED','ARCHIVED'
  )),
  autopilot_created boolean not null default false,
  created_by_user_id uuid not null references auth.users(id),
  approved_by_user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date is null or start_date is null or end_date >= start_date)
);

create table if not exists public.campaign_items (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  project_id uuid references public.creative_projects(id) on delete set null,
  planned_date date,
  platform text not null,
  content_pillar_id uuid references public.brand_content_pillars(id) on delete set null,
  sequence_number integer not null check (sequence_number > 0),
  objective text,
  creative_type text not null,
  recipe_key text,
  brief text,
  status text not null default 'PLANNED',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (campaign_id, sequence_number)
);

alter table public.creative_projects
  add constraint creative_projects_campaign_fk
  foreign key (campaign_id) references public.campaigns(id) on delete set null;

alter table public.creative_projects
  add constraint creative_projects_content_pillar_fk
  foreign key (content_pillar_id) references public.brand_content_pillars(id) on delete set null;

alter table public.creative_projects
  add constraint creative_projects_current_version_fk
  foreign key (current_version_id) references public.creative_versions(id) on delete set null;

alter table public.generation_jobs
  add constraint generation_jobs_campaign_fk
  foreign key (campaign_id) references public.campaigns(id) on delete cascade;

create table if not exists public.carousel_slides (
  id uuid primary key default gen_random_uuid(),
  creative_version_id uuid not null references public.creative_versions(id) on delete cascade,
  slide_number smallint not null check (slide_number between 1 and 10),
  slide_type text not null check (slide_type in ('HOOK','CONTENT','PROOF','CTA')),
  headline text,
  body text,
  call_to_action text,
  source_asset_id uuid references public.assets(id) on delete set null,
  rendered_asset_id uuid references public.assets(id) on delete set null,
  layout_config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (creative_version_id, slide_number)
);

create table if not exists public.reel_scenes (
  id uuid primary key default gen_random_uuid(),
  creative_version_id uuid not null references public.creative_versions(id) on delete cascade,
  scene_number smallint not null check (scene_number between 1 and 20),
  scene_type text not null,
  duration_frames integer not null check (duration_frames > 0),
  headline text,
  body text,
  source_asset_ids uuid[] not null default '{}',
  motion_preset text,
  transition_preset text,
  voiceover_text text,
  layout_config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (creative_version_id, scene_number)
);

create table if not exists public.creative_reviews (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.creative_projects(id) on delete cascade,
  creative_version_id uuid not null references public.creative_versions(id) on delete cascade,
  reviewer_user_id uuid not null references auth.users(id),
  decision text not null check (decision in ('APPROVED','CHANGES_REQUESTED','REJECTED')),
  comment text,
  reason_codes text[] not null default '{}',
  created_at timestamptz not null default now()
);

create table if not exists public.creative_qa_results (
  id uuid primary key default gen_random_uuid(),
  creative_version_id uuid not null references public.creative_versions(id) on delete cascade,
  category text not null check (category in (
    'BRAND_ALIGNMENT','COPY_QUALITY','VISUAL_QUALITY','CLAIM_SAFETY',
    'PLATFORM_COMPLIANCE','DUPLICATION','TECHNICAL_RENDER','OVERALL'
  )),
  score numeric(5,2) not null check (score between 0 and 100),
  passed boolean not null,
  issues jsonb not null default '[]'::jsonb,
  recommendations jsonb not null default '[]'::jsonb,
  evaluator text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.publishing_jobs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.creative_projects(id) on delete cascade,
  creative_version_id uuid not null references public.creative_versions(id) on delete cascade,
  connection_id uuid references public.social_connections(id) on delete set null,
  scheduled_at timestamptz,
  status text not null default 'QUEUED'
    check (status in ('QUEUED','PROCESSING','SUCCEEDED','FAILED','CANCELLED')),
  external_post_id text,
  external_post_url text,
  attempt_count integer not null default 0,
  error_code text,
  user_error_message text,
  internal_error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.system_errors (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references public.workspaces(id) on delete cascade,
  job_id uuid references public.generation_jobs(id) on delete set null,
  severity text not null check (severity in ('INFO','WARNING','ERROR','CRITICAL')),
  category text not null,
  message text not null,
  stack_reference text,
  metadata jsonb not null default '{}'::jsonb,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.feature_flags (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references public.workspaces(id) on delete cascade,
  key text not null,
  enabled boolean not null default false,
  configuration jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists feature_flags_scope_key_idx
  on public.feature_flags (coalesce(workspace_id, '00000000-0000-0000-0000-000000000000'::uuid), key);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade,
  notification_type text not null,
  title text not null,
  message text,
  action_url text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.worker_heartbeats (
  worker_id text primary key,
  worker_type text not null,
  status text not null default 'ACTIVE',
  current_jobs integer not null default 0,
  metadata jsonb not null default '{}'::jsonb,
  heartbeat_at timestamptz not null default now(),
  started_at timestamptz not null default now()
);

create index if not exists brand_sources_lookup_idx on public.brand_sources(brand_id, source_type, fetched_at desc);
create index if not exists brand_facts_lookup_idx on public.brand_facts(brand_id, approval_status, fact_type);
create index if not exists brand_learning_recent_idx on public.brand_learning_events(brand_id, created_at desc);
create index if not exists content_ideas_workspace_idx on public.content_ideas(workspace_id, status, freshness_score desc);
create index if not exists campaigns_dates_idx on public.campaigns(workspace_id, start_date, end_date);
create index if not exists campaign_items_date_idx on public.campaign_items(campaign_id, planned_date, sequence_number);
create index if not exists creative_projects_library_idx on public.creative_projects(workspace_id, status, creative_type, updated_at desc);
create index if not exists generation_jobs_poll_idx on public.generation_jobs(status, next_attempt_at, priority, created_at);
create index if not exists publishing_jobs_schedule_idx on public.publishing_jobs(status, scheduled_at);
create index if not exists notifications_unread_idx on public.notifications(workspace_id, user_id, created_at desc) where read_at is null;

do $$ declare table_name text; begin
  foreach table_name in array array[
    'brand_facts','brand_audiences','brand_proof_points','brand_content_pillars',
    'brand_guidelines','brand_preferences','competitors','content_ideas','campaigns',
    'campaign_items','publishing_jobs','feature_flags'
  ] loop
    if not exists (
      select 1 from pg_trigger
      where tgname = table_name || '_set_updated_at'
    ) then
      execute format(
        'create trigger %I_set_updated_at before update on public.%I for each row execute function public.set_updated_at()',
        table_name,
        table_name
      );
    end if;
  end loop;
end $$;

create or replace function public.brandforge_workspace_for_brand(target_brand_id uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select workspace_id from public.brands where id = target_brand_id;
$$;

create or replace function public.brandforge_workspace_for_project(target_project_id uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select workspace_id from public.creative_projects where id = target_project_id;
$$;

alter table public.brand_sources enable row level security;
alter table public.brand_facts enable row level security;
alter table public.brand_audiences enable row level security;
alter table public.brand_proof_points enable row level security;
alter table public.brand_content_pillars enable row level security;
alter table public.brand_guidelines enable row level security;
alter table public.brand_preferences enable row level security;
alter table public.brand_learning_events enable row level security;
alter table public.competitors enable row level security;
alter table public.content_ideas enable row level security;
alter table public.campaigns enable row level security;
alter table public.campaign_items enable row level security;
alter table public.carousel_slides enable row level security;
alter table public.reel_scenes enable row level security;
alter table public.creative_reviews enable row level security;
alter table public.creative_qa_results enable row level security;
alter table public.publishing_jobs enable row level security;
alter table public.system_errors enable row level security;
alter table public.feature_flags enable row level security;
alter table public.notifications enable row level security;
alter table public.worker_heartbeats enable row level security;

do $$ declare
  table_name text;
  select_expression text;
  write_expression text;
begin
  foreach table_name in array array[
    'brand_sources','brand_facts','brand_audiences','brand_proof_points',
    'brand_content_pillars','brand_guidelines','brand_preferences','competitors'
  ] loop
    select_expression := format(
      'public.is_workspace_member(public.brandforge_workspace_for_brand(brand_id))'
    );
    write_expression := format(
      'public.has_workspace_role(public.brandforge_workspace_for_brand(brand_id), array[''OWNER'',''ADMIN'',''EDITOR'']::public.workspace_role[])'
    );
    execute format('create policy %I_select_member on public.%I for select using (%s)', table_name, table_name, select_expression);
    execute format('create policy %I_write_editor on public.%I for all using (%s) with check (%s)', table_name, table_name, write_expression, write_expression);
  end loop;
end $$;

create policy brand_learning_select_member on public.brand_learning_events
for select using (public.is_workspace_member(public.brandforge_workspace_for_brand(brand_id)));
create policy brand_learning_insert_editor on public.brand_learning_events
for insert with check (
  created_by_user_id = auth.uid()
  and public.has_workspace_role(
    public.brandforge_workspace_for_brand(brand_id),
    array['OWNER','ADMIN','EDITOR','REVIEWER']::public.workspace_role[]
  )
);

create policy content_ideas_select_member on public.content_ideas
for select using (public.is_workspace_member(workspace_id));
create policy content_ideas_write_editor on public.content_ideas
for all using (public.has_workspace_role(workspace_id, array['OWNER','ADMIN','EDITOR']::public.workspace_role[]))
with check (public.has_workspace_role(workspace_id, array['OWNER','ADMIN','EDITOR']::public.workspace_role[]));

create policy campaigns_select_member on public.campaigns
for select using (public.is_workspace_member(workspace_id));
create policy campaigns_write_editor on public.campaigns
for all using (public.has_workspace_role(workspace_id, array['OWNER','ADMIN','EDITOR']::public.workspace_role[]))
with check (public.has_workspace_role(workspace_id, array['OWNER','ADMIN','EDITOR']::public.workspace_role[]));

create policy campaign_items_select_member on public.campaign_items
for select using (exists (
  select 1 from public.campaigns c where c.id = campaign_id and public.is_workspace_member(c.workspace_id)
));
create policy campaign_items_write_editor on public.campaign_items
for all using (exists (
  select 1 from public.campaigns c where c.id = campaign_id
  and public.has_workspace_role(c.workspace_id, array['OWNER','ADMIN','EDITOR']::public.workspace_role[])
)) with check (exists (
  select 1 from public.campaigns c where c.id = campaign_id
  and public.has_workspace_role(c.workspace_id, array['OWNER','ADMIN','EDITOR']::public.workspace_role[])
));

do $$ declare table_name text; begin
  foreach table_name in array array['carousel_slides','reel_scenes','creative_qa_results']
  loop
    execute format(
      'create policy %I_select_member on public.%I for select using (
        exists (
          select 1 from public.creative_versions v
          join public.creative_projects p on p.id = v.project_id
          where v.id = creative_version_id and public.is_workspace_member(p.workspace_id)
        )
      )',
      table_name,
      table_name
    );
  end loop;
end $$;

create policy creative_reviews_select_member on public.creative_reviews
for select using (public.is_workspace_member(public.brandforge_workspace_for_project(project_id)));
create policy creative_reviews_insert_reviewer on public.creative_reviews
for insert with check (
  reviewer_user_id = auth.uid()
  and public.has_workspace_role(
    public.brandforge_workspace_for_project(project_id),
    array['OWNER','ADMIN','REVIEWER']::public.workspace_role[]
  )
);

create policy publishing_jobs_select_member on public.publishing_jobs
for select using (public.is_workspace_member(public.brandforge_workspace_for_project(project_id)));

create policy system_errors_internal_only on public.system_errors
for select using (false);
create policy worker_heartbeats_internal_only on public.worker_heartbeats
for select using (false);

create policy feature_flags_select_member on public.feature_flags
for select using (workspace_id is null or public.is_workspace_member(workspace_id));
create policy notifications_select_recipient on public.notifications
for select using (
  public.is_workspace_member(workspace_id)
  and (user_id is null or user_id = auth.uid())
);
create policy notifications_update_recipient on public.notifications
for update using (
  public.is_workspace_member(workspace_id)
  and (user_id is null or user_id = auth.uid())
) with check (
  public.is_workspace_member(workspace_id)
  and (user_id is null or user_id = auth.uid())
);

create or replace function public.claim_generation_job(
  worker text,
  lock_minutes integer default 10
) returns public.generation_jobs
language plpgsql security definer set search_path = public as $$
declare claimed public.generation_jobs;
begin
  select * into claimed
  from public.generation_jobs
  where status = 'QUEUED'
    and next_attempt_at <= now()
    and (lock_expires_at is null or lock_expires_at < now())
  order by priority asc, created_at asc
  for update skip locked
  limit 1;

  if claimed.id is null then return null; end if;

  update public.generation_jobs
  set status = 'PROCESSING',
      locked_at = now(),
      lock_expires_at = now() + make_interval(mins => greatest(1, lock_minutes)),
      locked_by = worker,
      heartbeat_at = now(),
      started_at = coalesce(started_at, now()),
      attempt_count = attempt_count + 1,
      updated_at = now()
  where id = claimed.id
  returning * into claimed;
  return claimed;
end $$;

create or replace function public.heartbeat_generation_job(job_id uuid, worker text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  update public.generation_jobs
  set heartbeat_at = now(), lock_expires_at = now() + interval '10 minutes', updated_at = now()
  where id = job_id and locked_by = worker and status = 'PROCESSING';
  return found;
end $$;

create or replace function public.complete_generation_job(
  job_id uuid,
  worker text,
  output jsonb default '{}'::jsonb
) returns boolean language plpgsql security definer set search_path = public as $$
begin
  update public.generation_jobs
  set status = 'SUCCEEDED', output_payload = output, completed_at = now(),
      locked_at = null, lock_expires_at = null, locked_by = null, updated_at = now()
  where id = job_id and locked_by = worker and status = 'PROCESSING';
  return found;
end $$;

create or replace function public.fail_generation_job(
  job_id uuid,
  worker text,
  code text,
  user_message text,
  internal_message text
) returns boolean language plpgsql security definer set search_path = public as $$
declare attempts integer; maximum integer;
begin
  select attempt_count, maximum_attempts into attempts, maximum
  from public.generation_jobs where id = job_id and locked_by = worker for update;
  if not found then return false; end if;

  update public.generation_jobs
  set status = case when attempts >= maximum then 'FAILED' else 'QUEUED' end,
      error_code = code,
      user_error_message = user_message,
      internal_error_message = internal_message,
      next_attempt_at = case
        when attempts >= maximum then next_attempt_at
        else now() + make_interval(secs => least(3600, power(2, attempts)::integer * 15))
      end,
      completed_at = case when attempts >= maximum then now() else null end,
      locked_at = null, lock_expires_at = null, locked_by = null, updated_at = now()
  where id = job_id;
  return true;
end $$;

revoke all on function public.claim_generation_job(text, integer) from public, anon, authenticated;
revoke all on function public.heartbeat_generation_job(uuid, text) from public, anon, authenticated;
revoke all on function public.complete_generation_job(uuid, text, jsonb) from public, anon, authenticated;
revoke all on function public.fail_generation_job(uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function public.claim_generation_job(text, integer) to service_role;
grant execute on function public.heartbeat_generation_job(uuid, text) to service_role;
grant execute on function public.complete_generation_job(uuid, text, jsonb) to service_role;
grant execute on function public.fail_generation_job(uuid, text, text, text, text) to service_role;

create or replace function public.set_current_creative_version()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.creative_projects
  set current_version_id = new.id, approved_by_user_id = null, updated_at = now()
  where id = new.project_id;
  return new;
end $$;

drop trigger if exists creative_version_sets_current on public.creative_versions;
create trigger creative_version_sets_current
after insert on public.creative_versions
for each row execute function public.set_current_creative_version();

create or replace function public.approve_creative_version(
  target_project_id uuid,
  target_version_id uuid,
  comment_text text default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare workspace uuid; review_id uuid;
begin
  select workspace_id into workspace from public.creative_projects where id = target_project_id;
  if workspace is null or not public.has_workspace_role(
    workspace,
    array['OWNER','ADMIN','REVIEWER']::public.workspace_role[]
  ) then raise exception 'workspace_access_denied'; end if;

  if not exists (
    select 1 from public.creative_projects
    where id = target_project_id and current_version_id = target_version_id
  ) then raise exception 'stale_creative_version'; end if;

  insert into public.creative_reviews(
    project_id, creative_version_id, reviewer_user_id, decision, comment
  ) values (
    target_project_id, target_version_id, auth.uid(), 'APPROVED', comment_text
  ) returning id into review_id;

  update public.creative_projects
  set approved_by_user_id = auth.uid(), updated_at = now()
  where id = target_project_id;
  return review_id;
end $$;

grant execute on function public.approve_creative_version(uuid, uuid, text) to authenticated;
