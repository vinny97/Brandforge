alter table public.business_research_assets
  add column if not exists page_url text,
  add column if not exists page_title text,
  add column if not exists alt_text text,
  add column if not exists nearby_heading text,
  add column if not exists nearby_text text,
  add column if not exists inferred_asset_type text not null default 'unknown',
  add column if not exists inferred_subjects text[] not null default '{}',
  add column if not exists related_product_or_service text,
  add column if not exists ownership_basis text not null default 'confirmed_domain',
  add column if not exists source_fingerprint text,
  add column if not exists width integer,
  add column if not exists height integer,
  add column if not exists mime_type text;

alter table public.business_research_assets
  drop constraint if exists business_research_assets_inferred_asset_type_check;
alter table public.business_research_assets
  add constraint business_research_assets_inferred_asset_type_check check (
    inferred_asset_type in (
      'product_photo', 'service_photo', 'product_screenshot', 'founder_photo',
      'team_photo', 'location_photo', 'packaging_photo', 'logo', 'icon',
      'testimonial_avatar', 'decorative', 'unknown'
    )
  );

alter table public.business_research_assets
  drop constraint if exists business_research_assets_ownership_basis_check;
alter table public.business_research_assets
  add constraint business_research_assets_ownership_basis_check check (
    ownership_basis = 'confirmed_domain'
  );

create index if not exists business_research_assets_brand_fingerprint_idx
  on public.business_research_assets(brand_id, source_fingerprint)
  where source_fingerprint is not null;

create index if not exists business_research_assets_brand_type_status_idx
  on public.business_research_assets(brand_id, inferred_asset_type, approval_status, created_at desc);

comment on column public.business_research_assets.approval_status is
  'Firecrawl discoveries remain PENDING (customer-facing proposed) until an explicit approval action.';
