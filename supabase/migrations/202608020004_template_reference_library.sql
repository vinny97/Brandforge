-- Template intelligence, T1/T2 foundation.
-- Reference creatives are internal art-direction records. They are deliberately
-- separate from customer assets and never become production creative assets.

create table public.template_references (
  id uuid primary key default gen_random_uuid(),
  workspace_scope uuid references public.workspaces(id) on delete cascade,
  source_type text not null check (source_type in ('LOCAL_REFERENCE_LIBRARY', 'CURATED_UPLOAD', 'LICENSED_REFERENCE')),
  source_label text not null check (char_length(source_label) between 1 and 180),
  source_path text not null unique check (char_length(source_path) between 1 and 500),
  storage_path text,
  thumbnail_path text,
  original_width integer check (original_width is null or original_width > 0),
  original_height integer check (original_height is null or original_height > 0),
  mime_type text check (mime_type is null or mime_type in ('image/png', 'image/jpeg', 'image/webp', 'image/svg+xml')),
  industry_hint text,
  business_model_hint text,
  reference_family text,
  layout_type text,
  uses_product boolean not null default false,
  uses_person boolean not null default false,
  uses_before_after boolean not null default false,
  uses_comparison boolean not null default false,
  uses_testimonial boolean not null default false,
  uses_price boolean not null default false,
  uses_callouts boolean not null default false,
  uses_logo boolean not null default false,
  text_density smallint not null default 0 check (text_density between 0 and 5),
  image_count smallint not null default 1 check (image_count between 0 and 12),
  quality_score smallint not null default 0 check (quality_score between 0 and 100),
  reusability_score smallint not null default 0 check (reusability_score between 0 and 100),
  risk_score smallint not null default 0 check (risk_score between 0 and 100),
  copyright_risk smallint not null default 100 check (copyright_risk between 0 and 100),
  rebuild_priority smallint not null default 0 check (rebuild_priority between 0 and 100),
  status text not null default 'IMPORTED' check (status in ('IMPORTED', 'CLASSIFIED', 'CLUSTERED', 'SHORTLISTED', 'APPROVED_FOR_REBUILD', 'REJECTED', 'CONVERTED', 'ARCHIVED')),
  notes text,
  analysis jsonb not null default '{}'::jsonb check (jsonb_typeof(analysis) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index template_references_status_priority_idx
  on public.template_references(status, rebuild_priority desc, updated_at desc);
create index template_references_family_idx
  on public.template_references(reference_family, business_model_hint);
create index template_references_scope_idx
  on public.template_references(workspace_scope, updated_at desc);

create table public.template_reference_tags (
  id uuid primary key default gen_random_uuid(),
  reference_id uuid not null references public.template_references(id) on delete cascade,
  tag text not null check (tag ~ '^[a-z0-9][a-z0-9_-]{0,63}$'),
  tag_type text not null check (tag_type in ('AUTO', 'MANUAL', 'SYSTEM')),
  created_at timestamptz not null default now(),
  unique(reference_id, tag, tag_type)
);
create index template_reference_tags_lookup_idx
  on public.template_reference_tags(tag, tag_type);

create table public.template_reference_clusters (
  id uuid primary key default gen_random_uuid(),
  cluster_key text not null unique check (cluster_key ~ '^[a-z0-9][a-z0-9_-]{1,180}$'),
  cluster_name text not null check (char_length(cluster_name) between 2 and 140),
  family text,
  business_model_hint text,
  description text,
  priority_score smallint not null default 0 check (priority_score between 0 and 100),
  status text not null default 'DRAFT' check (status in ('DRAFT', 'REVIEW', 'SHORTLISTED', 'APPROVED', 'ARCHIVED')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index template_reference_clusters_priority_idx
  on public.template_reference_clusters(status, priority_score desc, updated_at desc);

create table public.template_reference_cluster_items (
  id uuid primary key default gen_random_uuid(),
  cluster_id uuid not null references public.template_reference_clusters(id) on delete cascade,
  reference_id uuid not null references public.template_references(id) on delete cascade,
  role text not null check (role in ('ANCHOR', 'STRONG_EXAMPLE', 'VARIANT', 'DUPLICATE', 'OUTLIER')),
  similarity_score smallint check (similarity_score is null or similarity_score between 0 and 100),
  created_at timestamptz not null default now(),
  unique(cluster_id, reference_id)
);
create index template_reference_cluster_items_reference_idx
  on public.template_reference_cluster_items(reference_id);

create table public.template_rebuild_candidates (
  id uuid primary key default gen_random_uuid(),
  reference_id uuid references public.template_references(id) on delete cascade,
  cluster_id uuid references public.template_reference_clusters(id) on delete cascade,
  proposed_family text not null,
  priority_score smallint not null default 0 check (priority_score between 0 and 100),
  reason_summary text not null check (char_length(reason_summary) between 1 and 1200),
  recommended_action text not null check (recommended_action in ('REBUILD_AS_NEW_FAMILY', 'REBUILD_AS_VARIANT', 'KEEP_AS_REFERENCE_ONLY', 'REJECT')),
  approved boolean not null default false,
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (num_nonnulls(reference_id, cluster_id) = 1),
  check ((approved and approved_at is not null) or not approved)
);
create unique index template_rebuild_candidates_reference_unique
  on public.template_rebuild_candidates(reference_id) where reference_id is not null;
create unique index template_rebuild_candidates_cluster_unique
  on public.template_rebuild_candidates(cluster_id) where cluster_id is not null;

create trigger template_references_set_updated_at
before update on public.template_references for each row execute function public.set_updated_at();
create trigger template_reference_clusters_set_updated_at
before update on public.template_reference_clusters for each row execute function public.set_updated_at();
create trigger template_rebuild_candidates_set_updated_at
before update on public.template_rebuild_candidates for each row execute function public.set_updated_at();

-- These records contain third-party reference imagery and are intentionally not
-- exposed through customer RLS. Internal admin server actions use the service
-- role only after the existing internal-admin access check.
alter table public.template_references enable row level security;
alter table public.template_reference_tags enable row level security;
alter table public.template_reference_clusters enable row level security;
alter table public.template_reference_cluster_items enable row level security;
alter table public.template_rebuild_candidates enable row level security;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'template-references',
  'template-references',
  false,
  20971520,
  array['image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

comment on table public.template_references is
  'Internal reference artwork for template analysis only. Never eligible as a customer asset or production creative.';
