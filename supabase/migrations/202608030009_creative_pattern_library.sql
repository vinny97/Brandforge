-- Phase 4: approved patterns are a small, intentional library rather than a
-- one-row-per-ad by-product. A merged pattern retains its approved abstraction.

alter table public.creative_patterns
  add column if not exists family text,
  add column if not exists approved_by_user_id uuid references auth.users(id) on delete set null,
  add column if not exists approved_at timestamptz,
  add column if not exists archived_at timestamptz,
  add column if not exists merged_into_pattern_id uuid references public.creative_patterns(id) on delete set null;

update public.creative_patterns
set family = 'PROBLEM_SOLUTION'
where family is null;

alter table public.creative_patterns
  alter column family set not null;
alter table public.creative_patterns
  add constraint creative_patterns_family_check
  check (family in (
    'NUMBERED_EDUCATIONAL',
    'PROBLEM_SOLUTION',
    'COMPARISON',
    'FEATURE_BREAKDOWN',
    'TESTIMONIAL_PROOF',
    'OFFER_ANNOUNCEMENT'
  ));

create index creative_patterns_family_idx
  on public.creative_patterns(family, format, status, quality_score desc);
create index creative_patterns_merge_idx
  on public.creative_patterns(merged_into_pattern_id)
  where merged_into_pattern_id is not null;
