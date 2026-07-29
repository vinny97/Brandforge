alter table public.business_research_runs
  add column if not exists internal_outcome text check (internal_outcome in ('PREFERRED', 'USABLE', 'NEEDS_WORK', 'UNUSABLE')),
  add column if not exists internal_notes text;
