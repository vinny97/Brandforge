-- Add CreativeDNA column to brands table.
-- Stores a JSON object mapping each attribute key (photography, typography,
-- composition, colours, copy, motion) to the chosen option ID string.
-- This feeds directly into AI image/video generation prompts and autopilot strategy.

alter table public.brands
  add column if not exists creative_dna jsonb
    default '{}'::jsonb
    check (jsonb_typeof(creative_dna) = 'object');

comment on column public.brands.creative_dna is
  'Creative DNA profile from onboarding visual preferences — maps attributes to selected option IDs.';
