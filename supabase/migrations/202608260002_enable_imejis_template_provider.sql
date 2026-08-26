alter table public.template_provider_cache
  drop constraint if exists template_provider_cache_provider_check;

alter table public.template_provider_cache
  add constraint template_provider_cache_provider_check
  check (provider in ('RENDRKIT', 'IMEJIS'));
