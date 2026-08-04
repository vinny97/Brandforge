-- Exact Meta page resolution metadata for competitor monitoring.
-- Keyword search is discovery-only; scheduled collection requires meta_page_id.

alter table public.creative_sources
  add column if not exists page_resolution_method text
    check (
      page_resolution_method is null
      or page_resolution_method in (
        'WEBSITE_SOCIAL_LINK',
        'FIRECRAWL_SOCIAL_LINK',
        'SEARCH_PROVIDER',
        'META_DISCOVERY',
        'CUSTOMER_PROVIDED',
        'ADMIN_PROVIDED'
      )
    ),
  add column if not exists page_resolution_confidence numeric(4,3)
    check (
      page_resolution_confidence is null
      or (page_resolution_confidence >= 0 and page_resolution_confidence <= 1)
    ),
  add column if not exists page_resolved_at timestamptz,
  add column if not exists exact_page_resolved boolean not null default false,
  add column if not exists competitor_domain text,
  add column if not exists last_collection_mode text
    check (
      last_collection_mode is null
      or last_collection_mode in (
        'ACTIVE',
        'HISTORICAL_FALLBACK',
        'KEYWORD_DISCOVERY',
        'PAGE'
      )
    ),
  add column if not exists last_collection_rejected_ads integer not null default 0
    check (last_collection_rejected_ads >= 0),
  add column if not exists last_preflight_status text
    check (
      last_preflight_status is null
      or last_preflight_status in (
        'STRONG',
        'VALID_WITH_HISTORICAL_ADS',
        'VALID_NO_ADS',
        'UNRESOLVED',
        'WRONG_PAGE',
        'FAILED'
      )
    ),
  add column if not exists last_preflight_at timestamptz,
  add column if not exists last_preflight_active_ads integer
    check (last_preflight_active_ads is null or last_preflight_active_ads >= 0),
  add column if not exists last_preflight_usable_ads integer
    check (last_preflight_usable_ads is null or last_preflight_usable_ads >= 0);

update public.creative_sources
set exact_page_resolved = true,
    page_resolution_method = coalesce(page_resolution_method, 'CUSTOMER_PROVIDED'),
    page_resolved_at = coalesce(page_resolved_at, updated_at, created_at)
where meta_page_id is not null
  and meta_page_id ~ '^[0-9]{5,30}$'
  and exact_page_resolved = false;

alter table public.creative_collection_runs
  add column if not exists collection_mode text
    check (
      collection_mode is null
      or collection_mode in (
        'ACTIVE',
        'HISTORICAL_FALLBACK',
        'KEYWORD_DISCOVERY',
        'PAGE'
      )
    ),
  add column if not exists ads_rejected integer not null default 0
    check (ads_rejected >= 0);

-- Weekly monitoring should prefer sources that already have a resolved page id.
create index if not exists creative_sources_monitoring_ready_idx
  on public.creative_sources (
    is_active,
    collection_enabled,
    source_type,
    exact_page_resolved,
    last_collection_finished_at
  )
  where is_active = true and collection_enabled = true;
