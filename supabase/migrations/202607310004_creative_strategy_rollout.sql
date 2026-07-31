-- Per-workspace rollout controls keep the new pipeline reversible while the
-- legacy renderer remains available during the beta observation window.
alter table public.workspace_settings
  add column if not exists creative_strategy_enabled boolean not null default false,
  add column if not exists creative_variety_enabled boolean not null default false,
  add column if not exists ai_visual_mode text not null default 'disabled'
    check (ai_visual_mode in ('disabled', 'supporting_visuals_only', 'allowed_with_review', 'autopilot_allowed')),
  add column if not exists ai_image_primary_provider text,
  add column if not exists ai_image_fallback_provider text,
  add column if not exists legacy_creative_pipeline_enabled boolean not null default true;

comment on column public.workspace_settings.creative_strategy_enabled is 'Enables the strategy-first creative pipeline for this workspace.';
