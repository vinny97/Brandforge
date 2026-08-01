alter type public.asset_source add value if not exists 'STOCK';

alter table public.creative_versions
  add column if not exists slideshow_generation_settings jsonb not null default '{}'::jsonb,
  add column if not exists slideshow_source_plan jsonb not null default '{}'::jsonb;

alter table public.creative_versions
  drop constraint if exists creative_versions_slideshow_generation_settings_check,
  drop constraint if exists creative_versions_slideshow_source_plan_check;
alter table public.creative_versions
  add constraint creative_versions_slideshow_generation_settings_check
    check (jsonb_typeof(slideshow_generation_settings) = 'object'),
  add constraint creative_versions_slideshow_source_plan_check
    check (jsonb_typeof(slideshow_source_plan) = 'object');

alter table public.creative_source_selections
  add column if not exists workspace_visual_preference text,
  add column if not exists slideshow_visual_override text,
  add column if not exists effective_visual_preference text,
  add column if not exists stock_allowed boolean,
  add column if not exists ai_allowed boolean,
  add column if not exists evidence_override boolean not null default false;

alter table public.creative_source_selections
  drop constraint if exists creative_source_selections_workspace_visual_preference_check,
  drop constraint if exists creative_source_selections_slideshow_visual_override_check,
  drop constraint if exists creative_source_selections_effective_visual_preference_check;
alter table public.creative_source_selections
  add constraint creative_source_selections_workspace_visual_preference_check
    check (workspace_visual_preference is null or workspace_visual_preference in ('real_assets','balanced','general_images')),
  add constraint creative_source_selections_slideshow_visual_override_check
    check (slideshow_visual_override is null or slideshow_visual_override in ('workspace_default','real_assets','balanced','general_images')),
  add constraint creative_source_selections_effective_visual_preference_check
    check (effective_visual_preference is null or effective_visual_preference in ('real_assets','balanced','general_images'));

create index if not exists creative_source_selections_visual_preference_idx
  on public.creative_source_selections(workspace_id, effective_visual_preference, created_at desc)
  where selected = true;
