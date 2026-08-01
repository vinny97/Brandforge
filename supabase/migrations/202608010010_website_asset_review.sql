alter table public.business_research_assets
  add column if not exists classification text,
  add column if not exists is_preferred boolean not null default false,
  add column if not exists do_not_use boolean not null default false,
  add column if not exists decorative_only boolean not null default false,
  add column if not exists file_size_bytes bigint,
  add column if not exists reviewed_by_user_id uuid references auth.users(id) on delete set null,
  add column if not exists reviewed_at timestamptz,
  add column if not exists imported_asset_id uuid references public.assets(id) on delete set null;

alter table public.business_research_assets
  drop constraint if exists business_research_assets_classification_check;
alter table public.business_research_assets
  add constraint business_research_assets_classification_check check (
    classification is null or classification in (
      'product_photo', 'service_photo', 'product_screenshot', 'founder_photo',
      'team_photo', 'location_photo', 'packaging_photo', 'customer_evidence',
      'testimonial_evidence', 'background', 'illustration', 'logo',
      'decorative', 'unknown'
    )
  );

create index if not exists business_research_assets_review_queue_idx
  on public.business_research_assets(workspace_id, brand_id, approval_status, created_at desc)
  where do_not_use = false;

update public.business_research_assets
set
  mime_type = coalesce(mime_type, metadata ->> 'mimeType'),
  width = coalesce(width, nullif(metadata ->> 'width', '')::integer),
  height = coalesce(height, nullif(metadata ->> 'height', '')::integer)
where mime_type is null or width is null or height is null;
