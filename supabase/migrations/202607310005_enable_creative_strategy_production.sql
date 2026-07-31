-- Strategy-first generation becomes the production default for every
-- workspace. Legacy remains available only as an explicit rollback path.
alter table public.workspace_settings
  alter column creative_strategy_enabled set default true,
  alter column creative_variety_enabled set default true,
  alter column ai_visual_mode set default 'supporting_visuals_only',
  alter column ai_image_primary_provider set default 'riverflow',
  alter column ai_image_fallback_provider set default 'openai';

update public.workspace_settings
set creative_strategy_enabled = true,
    creative_variety_enabled = true,
    ai_visual_mode = case
      when ai_visual_mode = 'autopilot_allowed' then ai_visual_mode
      else 'supporting_visuals_only'
    end,
    ai_image_primary_provider = 'riverflow',
    ai_image_fallback_provider = 'openai';
