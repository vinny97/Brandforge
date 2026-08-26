-- Reference-driven AI art direction. Third-party images remain internal
-- inspiration records and are never eligible as customer-facing source assets.

create table public.creative_references (
  id uuid primary key default gen_random_uuid(),
  source text not null check (source in ('PREDIS_REFERENCE', 'MANUAL_UPLOAD', 'COMPETITOR_REFERENCE', 'INTERNAL_REFERENCE', 'OTHER_LIBRARY')),
  source_url text,
  local_asset_id uuid references public.assets(id) on delete set null,
  checksum text not null unique check (char_length(checksum) between 32 and 128),
  width integer check (width is null or width > 0),
  height integer check (height is null or height > 0),
  aspect_ratio text,
  business_types text[] not null default '{}',
  content_purposes text[] not null default '{}',
  marketing_goals text[] not null default '{}',
  creative_context text not null default 'ORGANIC_SOCIAL' check (creative_context in ('ORGANIC_SOCIAL', 'PROMOTIONAL_SOCIAL', 'PAID_AD')),
  template_family text,
  layout_family text not null,
  style_tags text[] not null default '{}',
  tone_tags text[] not null default '{}',
  asset_requirements text[] not null default '{}',
  image_count smallint not null default 0 check (image_count between 0 and 12),
  text_density text not null default 'MEDIUM' check (text_density in ('NONE', 'LOW', 'MEDIUM', 'HIGH')),
  organic_suitability_score numeric(4,3) not null default 0 check (organic_suitability_score between 0 and 1),
  promotional_suitability_score numeric(4,3) not null default 0 check (promotional_suitability_score between 0 and 1),
  paid_ad_suitability_score numeric(4,3) not null default 0 check (paid_ad_suitability_score between 0 and 1),
  reusability_score numeric(4,3) not null default 0 check (reusability_score between 0 and 1),
  visual_quality_score numeric(4,3) not null default 0 check (visual_quality_score between 0 and 1),
  enabled boolean not null default false,
  classification jsonb not null default '{}'::jsonb check (jsonb_typeof(classification) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (source_url is not null or local_asset_id is not null)
);

create index creative_references_retrieval_idx
  on public.creative_references (enabled, creative_context, organic_suitability_score desc, visual_quality_score desc);
create index creative_references_layout_idx on public.creative_references (layout_family);

create table public.creative_reference_usages (
  id uuid primary key default gen_random_uuid(),
  reference_id uuid not null references public.creative_references(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  creative_version_id uuid references public.creative_versions(id) on delete set null,
  presentation_strategy text not null,
  created_at timestamptz not null default now()
);
create index creative_reference_usages_recent_idx
  on public.creative_reference_usages (brand_id, created_at desc);

create trigger creative_references_set_updated_at
before update on public.creative_references for each row execute function public.set_updated_at();

alter table public.creative_references enable row level security;
alter table public.creative_reference_usages enable row level security;

comment on table public.creative_references is
  'Internal art-direction references only. They may guide AI composition but must never be rendered or published as customer content.';
