-- Daily / onboarding Instagram post harvesting via Instaloader.
-- Customer-owned Instagram posts are stored separately from internal
-- template_references so client media never leaks into the global template
-- library. Derived templates are workspace-scoped and renderer-compatible
-- (stored_layered JSON).

create table if not exists public.instagram_profiles (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  handle text not null check (handle ~ '^[a-z0-9._]{1,30}$'),
  profile_url text not null,
  instagram_user_id text,
  full_name text,
  biography text,
  followers integer,
  following integer,
  post_count integer,
  is_private boolean,
  is_verified boolean,
  profile_pic_storage_path text,
  status text not null default 'ACTIVE'
    check (status in ('ACTIVE', 'PAUSED', 'ERROR')),
  last_synced_at timestamptz,
  last_error text,
  metadata jsonb not null default '{}'::jsonb
    check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (brand_id, handle)
);

create index if not exists instagram_profiles_workspace_idx
  on public.instagram_profiles (workspace_id, status);
create index if not exists instagram_profiles_due_sync_idx
  on public.instagram_profiles (status, last_synced_at nulls first);

create table if not exists public.instagram_posts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  profile_id uuid not null references public.instagram_profiles(id) on delete cascade,
  instagram_post_id text,
  shortcode text not null,
  permalink text,
  caption text,
  media_type text not null default 'IMAGE'
    check (media_type in ('IMAGE', 'CAROUSEL', 'VIDEO', 'REEL')),
  product_type text,
  taken_at timestamptz,
  media_storage_path text,
  media_mime_type text,
  media_width integer,
  media_height integer,
  video_duration_seconds numeric,
  like_count integer,
  comment_count integer,
  play_count integer,
  analysis_status text not null default 'PENDING'
    check (analysis_status in ('PENDING', 'COMPLETED', 'FAILED', 'SKIPPED')),
  analysis jsonb,
  analysis_version text,
  analysed_at timestamptz,
  analysis_error text,
  metadata jsonb not null default '{}'::jsonb
    check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (profile_id, shortcode)
);

create index if not exists instagram_posts_workspace_idx
  on public.instagram_posts (workspace_id, taken_at desc nulls last);
create index if not exists instagram_posts_brand_recent_idx
  on public.instagram_posts (brand_id, taken_at desc nulls last);
create index if not exists instagram_posts_profile_recent_idx
  on public.instagram_posts (profile_id, taken_at desc nulls last);

create table if not exists public.instagram_derived_templates (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  source_post_id uuid references public.instagram_posts(id) on delete set null,
  template_key text not null check (template_key ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  name text not null,
  family text not null,
  description text,
  status text not null default 'DRAFT'
    check (status in ('DRAFT', 'APPROVED', 'ARCHIVED')),
  recommended_mode text not null default 'EDITABLE_JSON'
    check (recommended_mode in ('EDITABLE_JSON', 'AI_RECREATE')),
  quality_score integer not null default 0 check (quality_score between 0 and 100),
  reusability_score integer not null default 0 check (reusability_score between 0 and 100),
  sample_copy jsonb not null default '{}'::jsonb
    check (jsonb_typeof(sample_copy) = 'object'),
  render_schema jsonb not null
    check (jsonb_typeof(render_schema) = 'object'),
  analysis jsonb not null default '{}'::jsonb
    check (jsonb_typeof(analysis) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, template_key)
);

create index if not exists instagram_derived_templates_brand_idx
  on public.instagram_derived_templates (brand_id, status, created_at desc);
create index if not exists instagram_derived_templates_source_post_idx
  on public.instagram_derived_templates (source_post_id);

create table if not exists public.instagram_harvest_runs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  profile_id uuid references public.instagram_profiles(id) on delete set null,
  mode text not null default 'DAILY'
    check (mode in ('DAILY', 'ONBOARDING', 'MANUAL')),
  status text not null default 'RUNNING'
    check (status in ('RUNNING', 'COMPLETED', 'FAILED')),
  posts_fetched integer not null default 0,
  posts_upserted integer not null default 0,
  posts_analysed integer not null default 0,
  templates_created integer not null default 0,
  error text,
  summary jsonb not null default '{}'::jsonb
    check (jsonb_typeof(summary) = 'object'),
  started_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists instagram_harvest_runs_brand_idx
  on public.instagram_harvest_runs (brand_id, started_at desc);

create trigger instagram_profiles_set_updated_at
  before update on public.instagram_profiles
  for each row execute function public.set_updated_at();
create trigger instagram_posts_set_updated_at
  before update on public.instagram_posts
  for each row execute function public.set_updated_at();
create trigger instagram_derived_templates_set_updated_at
  before update on public.instagram_derived_templates
  for each row execute function public.set_updated_at();

create trigger instagram_profiles_tenant_guard
  before insert or update on public.instagram_profiles
  for each row execute function public.enforce_workspace_brand_tenant();
create trigger instagram_posts_tenant_guard
  before insert or update on public.instagram_posts
  for each row execute function public.enforce_workspace_brand_tenant();
create trigger instagram_derived_templates_tenant_guard
  before insert or update on public.instagram_derived_templates
  for each row execute function public.enforce_workspace_brand_tenant();
create trigger instagram_harvest_runs_tenant_guard
  before insert or update on public.instagram_harvest_runs
  for each row execute function public.enforce_workspace_brand_tenant();

alter table public.instagram_profiles enable row level security;
alter table public.instagram_posts enable row level security;
alter table public.instagram_derived_templates enable row level security;
alter table public.instagram_harvest_runs enable row level security;

do $$ declare table_name text; begin
  foreach table_name in array array[
    'instagram_profiles',
    'instagram_posts',
    'instagram_derived_templates',
    'instagram_harvest_runs'
  ] loop
    execute format(
      'create policy %I_select_member on public.%I for select using (public.is_workspace_member(workspace_id))',
      table_name,
      table_name
    );
    execute format(
      'create policy %I_write_editor on public.%I for all using (public.has_workspace_role(workspace_id, array[''OWNER'',''ADMIN'',''EDITOR'']::public.workspace_role[])) with check (public.has_workspace_role(workspace_id, array[''OWNER'',''ADMIN'',''EDITOR'']::public.workspace_role[]))',
      table_name,
      table_name
    );
  end loop;
end $$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'instagram-media',
  'instagram-media',
  false,
  20971520,
  array['image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists instagram_media_select_member on storage.objects;
create policy instagram_media_select_member on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'instagram-media'
    and public.is_workspace_member((storage.foldername(name))[1]::uuid)
  );

drop policy if exists instagram_media_write_editor on storage.objects;
create policy instagram_media_write_editor on storage.objects
  for all
  to authenticated
  using (
    bucket_id = 'instagram-media'
    and public.has_workspace_role(
      (storage.foldername(name))[1]::uuid,
      array['OWNER', 'ADMIN', 'EDITOR']::public.workspace_role[]
    )
  )
  with check (
    bucket_id = 'instagram-media'
    and public.has_workspace_role(
      (storage.foldername(name))[1]::uuid,
      array['OWNER', 'ADMIN', 'EDITOR']::public.workspace_role[]
    )
  );

comment on table public.instagram_profiles is
  'Customer-owned Instagram accounts tracked for daily Instaloader harvesting.';
comment on table public.instagram_posts is
  'Imported Instagram posts and abstract style analyses. Media lives in the private instagram-media bucket.';
comment on table public.instagram_derived_templates is
  'Workspace-scoped stored_layered templates derived from analysed Instagram posts.';
