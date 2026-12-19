-- Inputs that make the free onboarding previews commercially specific.
-- These are deliberately separate from long-term cadence/settings: they
-- describe what the customer wants the first two posts to achieve now.
alter table public.workspace_onboarding
  add column if not exists primary_offer_preference text,
  add column if not exists audience_focus_preference text;

comment on column public.workspace_onboarding.primary_offer_preference is
  'Confirmed product, service or offer to prioritise in onboarding previews.';
comment on column public.workspace_onboarding.audience_focus_preference is
  'Customer-selected audience intent for the first onboarding previews.';
