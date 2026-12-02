-- A compact, explainable record of the strategy shown before the first
-- previews. It deliberately stores choices and evidence summaries, not model
-- chain-of-thought or unverified claims.
alter table public.workspace_onboarding
  add column if not exists onboarding_brand_brief jsonb not null default '{}'::jsonb,
  add column if not exists onboarding_brand_brief_updated_at timestamptz;

comment on column public.workspace_onboarding.onboarding_brand_brief is
  'Saved customer choices and evidence summary used to create onboarding previews.';
