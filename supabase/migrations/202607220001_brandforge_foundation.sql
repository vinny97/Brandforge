create extension if not exists pgcrypto;

create type public.workspace_role as enum ('OWNER', 'ADMIN', 'EDITOR', 'VIEWER');
create type public.brand_onboarding_status as enum ('DRAFT', 'ANALYSING', 'REVIEW_REQUIRED', 'COMPLETE', 'FAILED');
create type public.product_service_type as enum ('PRODUCT', 'SERVICE');
create type public.creative_project_status as enum ('DRAFT', 'QUEUED', 'PLANNING', 'GENERATING_IMAGE', 'RENDERING', 'READY', 'FAILED', 'ARCHIVED');
create type public.output_format as enum ('INSTAGRAM_SQUARE', 'INSTAGRAM_PORTRAIT', 'INSTAGRAM_STORY');
create type public.asset_type as enum ('LOGO', 'WEBSITE_IMAGE', 'PRODUCT_IMAGE', 'GENERATED_IMAGE', 'FINAL_CREATIVE', 'REFERENCE_IMAGE');
create type public.asset_source as enum ('UPLOAD', 'WEBSITE_IMPORT', 'AI_GENERATED', 'RENDERED');
create type public.generation_job_type as enum ('WEBSITE_ANALYSIS', 'BRAND_PROFILE_GENERATION', 'CREATIVE_PLANNING', 'IMAGE_GENERATION', 'CREATIVE_RENDERING');
create type public.generation_job_status as enum ('QUEUED', 'PROCESSING', 'SUCCEEDED', 'FAILED', 'CANCELLED');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  created_by_user_id uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index workspaces_created_by_user_idx on public.workspaces(created_by_user_id);

create table public.workspace_members (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.workspace_role not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(workspace_id, user_id)
);
create index workspace_members_workspace_idx on public.workspace_members(workspace_id);
create index workspace_members_user_idx on public.workspace_members(user_id);

create table public.assets (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid,
  type public.asset_type not null,
  source public.asset_source not null,
  storage_bucket text not null,
  storage_path text not null unique,
  mime_type text not null check (mime_type in ('image/png', 'image/jpeg', 'image/webp', 'image/svg+xml')),
  width integer check (width is null or width > 0),
  height integer check (height is null or height > 0),
  file_size_bytes bigint not null check (file_size_bytes >= 0),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index assets_workspace_idx on public.assets(workspace_id);
create index assets_brand_idx on public.assets(brand_id);

create table public.brands (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 120),
  website_url text,
  industry text,
  short_description text,
  detailed_description text,
  target_audience text,
  brand_voice text,
  custom_brand_voice text,
  visual_style text,
  primary_colour text not null default '#6F4E37' check (primary_colour ~ '^#[0-9A-Fa-f]{6}$'),
  secondary_colour text not null default '#F4EDE4' check (secondary_colour ~ '^#[0-9A-Fa-f]{6}$'),
  accent_colour text not null default '#C45A2D' check (accent_colour ~ '^#[0-9A-Fa-f]{6}$'),
  light_background_colour text not null default '#FFFDF9' check (light_background_colour ~ '^#[0-9A-Fa-f]{6}$'),
  dark_background_colour text not null default '#211A17' check (dark_background_colour ~ '^#[0-9A-Fa-f]{6}$'),
  default_call_to_action text,
  mission text,
  brand_guidelines text,
  required_phrases text[] not null default '{}',
  prohibited_words text[] not null default '{}',
  logo_asset_id uuid references public.assets(id) on delete set null,
  onboarding_status public.brand_onboarding_status not null default 'DRAFT',
  onboarding_completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.assets add constraint assets_brand_fk foreign key (brand_id) references public.brands(id) on delete cascade;
create index brands_workspace_idx on public.brands(workspace_id);
create index brands_status_idx on public.brands(workspace_id, onboarding_status);

create table public.products_services (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  type public.product_service_type not null,
  name text not null,
  description text,
  url text,
  price_text text,
  image_asset_id uuid references public.assets(id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index products_services_brand_idx on public.products_services(brand_id);

create table public.creative_projects (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id),
  title text not null,
  objective text not null,
  offer text,
  audience_override text,
  additional_instructions text,
  output_format public.output_format not null,
  status public.creative_project_status not null default 'DRAFT',
  created_by_user_id uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index creative_projects_workspace_idx on public.creative_projects(workspace_id, updated_at desc);
create index creative_projects_brand_idx on public.creative_projects(brand_id);
create index creative_projects_status_idx on public.creative_projects(workspace_id, status);

create table public.creative_versions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.creative_projects(id) on delete cascade,
  version_number integer not null check (version_number > 0),
  change_type text not null default 'INITIAL',
  headline text not null check (char_length(headline) <= 90),
  supporting_copy text check (char_length(supporting_copy) <= 180),
  call_to_action text not null check (char_length(call_to_action) <= 40),
  caption text not null check (char_length(caption) <= 2200),
  hashtags text[] not null default '{}',
  creative_brief jsonb not null,
  template_key text not null check (template_key in ('bold-headline', 'product-spotlight', 'educational-tip')),
  render_options jsonb not null default '{}'::jsonb,
  source_image_asset_id uuid references public.assets(id) on delete restrict,
  final_asset_id uuid references public.assets(id) on delete restrict,
  generation_provider text,
  text_model text,
  image_model text,
  copy_prompt text,
  image_prompt text,
  generation_metadata jsonb not null default '{}'::jsonb,
  created_by_user_id uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  unique(project_id, version_number)
);
create index creative_versions_project_idx on public.creative_versions(project_id, version_number desc);

create table public.generation_jobs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  project_id uuid references public.creative_projects(id) on delete cascade,
  job_type public.generation_job_type not null,
  status public.generation_job_status not null default 'QUEUED',
  idempotency_key text not null unique,
  attempt_count integer not null default 0 check (attempt_count >= 0),
  maximum_attempts integer not null default 3 check (maximum_attempts > 0),
  provider_request_id text,
  error_code text,
  user_error_message text,
  internal_error_message text,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index generation_jobs_workspace_idx on public.generation_jobs(workspace_id, created_at desc);
create index generation_jobs_project_idx on public.generation_jobs(project_id);

create table public.usage_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id),
  project_id uuid references public.creative_projects(id) on delete set null,
  event_type text not null,
  provider text,
  model text,
  quantity numeric not null default 1 check (quantity >= 0),
  estimated_cost numeric,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index usage_events_limit_idx on public.usage_events(workspace_id, event_type, created_at desc);

create or replace function public.set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end; $$;

do $$ declare table_name text; begin
  foreach table_name in array array['profiles','workspaces','workspace_members','brands','products_services','creative_projects','generation_jobs']
  loop execute format('create trigger %I_set_updated_at before update on public.%I for each row execute function public.set_updated_at()', table_name, table_name); end loop;
end $$;

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, display_name) values (new.id, coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1)));
  return new;
end; $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create or replace function public.is_workspace_member(target_workspace_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.workspace_members where workspace_id = target_workspace_id and user_id = auth.uid());
$$;

create or replace function public.has_workspace_role(target_workspace_id uuid, allowed public.workspace_role[]) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.workspace_members where workspace_id = target_workspace_id and user_id = auth.uid() and role = any(allowed));
$$;

grant execute on function public.is_workspace_member(uuid) to authenticated;
grant execute on function public.has_workspace_role(uuid, public.workspace_role[]) to authenticated;

alter table public.profiles enable row level security;
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.brands enable row level security;
alter table public.products_services enable row level security;
alter table public.creative_projects enable row level security;
alter table public.creative_versions enable row level security;
alter table public.assets enable row level security;
alter table public.generation_jobs enable row level security;
alter table public.usage_events enable row level security;

create policy profiles_select_own on public.profiles for select using (id = auth.uid());
create policy profiles_update_own on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());
create policy workspaces_select_member on public.workspaces for select using (public.is_workspace_member(id));
create policy workspaces_insert_owner on public.workspaces for insert with check (created_by_user_id = auth.uid());
create policy workspaces_update_admin on public.workspaces for update using (public.has_workspace_role(id, array['OWNER','ADMIN']::public.workspace_role[]));
create policy members_select_member on public.workspace_members for select using (public.is_workspace_member(workspace_id));
create policy members_insert_owner_bootstrap on public.workspace_members for insert with check (user_id = auth.uid() and (exists(select 1 from public.workspaces w where w.id = workspace_id and w.created_by_user_id = auth.uid()) or public.has_workspace_role(workspace_id, array['OWNER','ADMIN']::public.workspace_role[])));
create policy members_update_admin on public.workspace_members for update using (public.has_workspace_role(workspace_id, array['OWNER','ADMIN']::public.workspace_role[]));
create policy members_delete_owner on public.workspace_members for delete using (public.has_workspace_role(workspace_id, array['OWNER']::public.workspace_role[]));

create policy brands_select_member on public.brands for select using (public.is_workspace_member(workspace_id));
create policy brands_write_editor on public.brands for all using (public.has_workspace_role(workspace_id, array['OWNER','ADMIN','EDITOR']::public.workspace_role[])) with check (public.has_workspace_role(workspace_id, array['OWNER','ADMIN','EDITOR']::public.workspace_role[]));
create policy products_select_member on public.products_services for select using (exists(select 1 from public.brands b where b.id = brand_id and public.is_workspace_member(b.workspace_id)));
create policy products_write_editor on public.products_services for all using (exists(select 1 from public.brands b where b.id = brand_id and public.has_workspace_role(b.workspace_id, array['OWNER','ADMIN','EDITOR']::public.workspace_role[]))) with check (exists(select 1 from public.brands b where b.id = brand_id and public.has_workspace_role(b.workspace_id, array['OWNER','ADMIN','EDITOR']::public.workspace_role[])));
create policy projects_select_member on public.creative_projects for select using (public.is_workspace_member(workspace_id));
create policy projects_write_editor on public.creative_projects for all using (public.has_workspace_role(workspace_id, array['OWNER','ADMIN','EDITOR']::public.workspace_role[])) with check (public.has_workspace_role(workspace_id, array['OWNER','ADMIN','EDITOR']::public.workspace_role[]));
create policy versions_select_member on public.creative_versions for select using (exists(select 1 from public.creative_projects p where p.id = project_id and public.is_workspace_member(p.workspace_id)));
create policy versions_write_editor on public.creative_versions for all using (exists(select 1 from public.creative_projects p where p.id = project_id and public.has_workspace_role(p.workspace_id, array['OWNER','ADMIN','EDITOR']::public.workspace_role[]))) with check (exists(select 1 from public.creative_projects p where p.id = project_id and public.has_workspace_role(p.workspace_id, array['OWNER','ADMIN','EDITOR']::public.workspace_role[])));
create policy assets_select_member on public.assets for select using (public.is_workspace_member(workspace_id));
create policy assets_write_editor on public.assets for all using (public.has_workspace_role(workspace_id, array['OWNER','ADMIN','EDITOR']::public.workspace_role[])) with check (public.has_workspace_role(workspace_id, array['OWNER','ADMIN','EDITOR']::public.workspace_role[]));
create policy jobs_select_member on public.generation_jobs for select using (public.is_workspace_member(workspace_id));
create policy jobs_write_editor on public.generation_jobs for all using (public.has_workspace_role(workspace_id, array['OWNER','ADMIN','EDITOR']::public.workspace_role[])) with check (public.has_workspace_role(workspace_id, array['OWNER','ADMIN','EDITOR']::public.workspace_role[]));
create policy usage_select_member on public.usage_events for select using (public.is_workspace_member(workspace_id));
create policy usage_insert_editor on public.usage_events for insert with check (user_id = auth.uid() and public.has_workspace_role(workspace_id, array['OWNER','ADMIN','EDITOR']::public.workspace_role[]));

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('brandforge-assets', 'brandforge-assets', false, 20971520, array['image/png','image/jpeg','image/webp','image/svg+xml'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy storage_assets_read_member on storage.objects for select to authenticated
using (bucket_id = 'brandforge-assets' and public.is_workspace_member((storage.foldername(name))[2]::uuid));
create policy storage_assets_insert_editor on storage.objects for insert to authenticated
with check (bucket_id = 'brandforge-assets' and (storage.foldername(name))[1] = 'workspaces' and public.has_workspace_role((storage.foldername(name))[2]::uuid, array['OWNER','ADMIN','EDITOR']::public.workspace_role[]));
create policy storage_assets_delete_editor on storage.objects for delete to authenticated
using (bucket_id = 'brandforge-assets' and public.has_workspace_role((storage.foldername(name))[2]::uuid, array['OWNER','ADMIN','EDITOR']::public.workspace_role[]));
