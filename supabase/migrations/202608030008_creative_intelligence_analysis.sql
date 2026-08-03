-- Phase 3: make eligibility an explicit, auditable gate before any model work.

alter type public.generation_job_type add value if not exists 'FILTER_CREATIVE_ELIGIBILITY';

alter table public.discovered_creatives
  drop constraint if exists discovered_creatives_fetch_status_check;
alter table public.discovered_creatives
  add constraint discovered_creatives_fetch_status_check
  check (fetch_status in ('DISCOVERED','ANALYZED','FAILED','SKIPPED'));

create table public.creative_eligibilities (
  id uuid primary key default gen_random_uuid(),
  discovered_creative_id uuid not null unique references public.discovered_creatives(id) on delete cascade,
  eligible boolean not null,
  reasons text[] not null default '{}',
  media_quality_score numeric(4,3) not null default 0 check (media_quality_score between 0 and 1),
  copy_availability_score numeric(4,3) not null default 0 check (copy_availability_score between 0 and 1),
  pattern_usefulness_score numeric(4,3) not null default 0 check (pattern_usefulness_score between 0 and 1),
  relevance_score numeric(4,3) not null default 0 check (relevance_score between 0 and 1),
  evaluated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index creative_eligibilities_eligible_idx
  on public.creative_eligibilities(eligible, evaluated_at desc);
create trigger creative_eligibilities_set_updated_at
  before update on public.creative_eligibilities
  for each row execute function public.set_updated_at();

alter table public.creative_eligibilities enable row level security;
create policy creative_eligibilities_member on public.creative_eligibilities
  for select using (
    exists (
      select 1 from public.discovered_creatives creative
      where creative.id = discovered_creative_id
        and public.is_workspace_member(creative.workspace_id)
    )
  );
