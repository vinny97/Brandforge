-- Template intelligence, T3 foundation.
-- This catalog records governance and suitability metadata. The reviewed
-- TypeScript definition remains the only renderer-executable source of truth.

create table public.templates (
  id uuid primary key default gen_random_uuid(),
  template_key text not null unique check (template_key ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  name text not null check (char_length(name) between 2 and 120),
  family text not null check (char_length(family) between 2 and 80),
  version integer not null check (version > 0),
  status text not null default 'DRAFT' check (status in ('DRAFT', 'INTERNAL_TEST', 'APPROVED', 'DEPRECATED', 'ARCHIVED')),
  description text,
  supported_business_models text[] not null default '{}',
  supported_industries text[] not null default '{}',
  supported_characteristics text[] not null default '{}',
  supported_channels text[] not null default '{}',
  supported_formats text[] not null default '{}',
  supported_pillars text[] not null default '{}',
  supported_funnel_stages text[] not null default '{}',
  layout_engine text not null check (layout_engine in ('SHARP_SVG', 'REMOTION')),
  renderer_key text not null,
  risk_level text not null check (risk_level in ('LOW', 'MEDIUM', 'HIGH')),
  autopilot_eligible boolean not null default false,
  requires_evidence boolean not null default false,
  requires_permissions boolean not null default false,
  supports_brand_colors boolean not null default true,
  supports_logo boolean not null default false,
  supports_disclaimer boolean not null default false,
  min_assets smallint not null default 0 check (min_assets between 0 and 12),
  max_assets smallint not null default 0 check (max_assets between 0 and 12),
  copy_schema jsonb not null default '{}'::jsonb check (jsonb_typeof(copy_schema) = 'object'),
  slot_schema jsonb not null default '{}'::jsonb check (jsonb_typeof(slot_schema) = 'object'),
  render_schema jsonb not null default '{}'::jsonb check (jsonb_typeof(render_schema) = 'object'),
  qualification_schema jsonb not null default '{}'::jsonb check (jsonb_typeof(qualification_schema) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(template_key, version),
  check (min_assets <= max_assets)
);
create index templates_catalog_selection_idx
  on public.templates(status, family, risk_level, updated_at desc);

create table public.template_slots (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.templates(id) on delete cascade,
  slot_key text not null check (slot_key ~ '^[a-z][a-zA-Z0-9]{1,63}$'),
  slot_type text not null check (slot_type in ('IMAGE', 'TEXT', 'LOGO', 'BADGE', 'LABEL', 'CALLOUT', 'DISCLAIMER', 'PRICE', 'RATING')),
  required boolean not null default false,
  source_roles text[] not null default '{}',
  max_items smallint not null default 1 check (max_items between 1 and 12),
  constraints jsonb not null default '{}'::jsonb check (jsonb_typeof(constraints) = 'object'),
  default_style jsonb not null default '{}'::jsonb check (jsonb_typeof(default_style) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(template_id, slot_key)
);
create index template_slots_template_idx on public.template_slots(template_id);

create trigger templates_set_updated_at
before update on public.templates for each row execute function public.set_updated_at();
create trigger template_slots_set_updated_at
before update on public.template_slots for each row execute function public.set_updated_at();

alter table public.templates enable row level security;
alter table public.template_slots enable row level security;

comment on table public.templates is
  'Internal structured-template catalog. Approval here does not bypass code-based renderer qualification.';
