alter table public.template_provider_cache
  add column if not exists qualification_status text,
  add column if not exists qualification_report jsonb not null default '{}'::jsonb;

alter table public.template_provider_cache
  drop constraint if exists template_provider_cache_qualification_status_check;

alter table public.template_provider_cache
  add constraint template_provider_cache_qualification_status_check
  check (qualification_status is null or qualification_status in (
    'QUALIFIED_FOR_QA',
    'REJECTED_SLOT_MODEL',
    'REJECTED_VISUAL_QUALITY',
    'REJECTED_AD_STYLE',
    'REJECTED_LAYOUT_LIMITATION'
  ));
