create type public.asset_approval_status as enum (
  'PENDING', 'APPROVED', 'REJECTED', 'ARCHIVED'
);

create type public.asset_eligibility_status as enum (
  'READY_TO_USE', 'NEEDS_REVIEW', 'UNSUITABLE'
);

alter table public.assets
  add column approval_status public.asset_approval_status not null default 'APPROVED',
  add column eligibility_status public.asset_eligibility_status not null default 'NEEDS_REVIEW',
  add column is_preferred boolean not null default false,
  add column do_not_use boolean not null default false,
  add column source_fingerprint text,
  add column subject_tags text[] not null default '{}';

create index assets_selection_idx
  on public.assets (workspace_id, brand_id, approval_status, eligibility_status, is_preferred)
  where do_not_use = false;

create index assets_source_fingerprint_idx
  on public.assets (brand_id, source_fingerprint)
  where source_fingerprint is not null;
