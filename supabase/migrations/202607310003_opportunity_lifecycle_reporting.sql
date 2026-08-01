alter type public.opportunity_status add value if not exists 'PUBLISHED';

alter table public.campaigns
  add column if not exists source_opportunity_id uuid
  references public.opportunities(id) on delete set null;
create index if not exists campaigns_source_opportunity_idx
  on public.campaigns(source_opportunity_id)
  where source_opportunity_id is not null;
