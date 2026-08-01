alter table public.workspace_settings
  add column if not exists slideshow_visual_preference text not null default 'balanced',
  add column if not exists allow_stock_supporting_images boolean not null default true,
  add column if not exists allow_ai_supporting_images boolean not null default false;

alter table public.workspace_settings
  drop constraint if exists workspace_settings_slideshow_visual_preference_check;

alter table public.workspace_settings
  add constraint workspace_settings_slideshow_visual_preference_check
  check (slideshow_visual_preference in (
    'real_assets',
    'balanced',
    'general_images'
  ));

update public.workspace_settings
set slideshow_visual_preference = 'balanced'
where slideshow_visual_preference is null;

comment on column public.workspace_settings.slideshow_visual_preference is
  'Customer preference for real, balanced or general slideshow supporting imagery.';
comment on column public.workspace_settings.allow_stock_supporting_images is
  'Separate permission for licensed supporting imagery.';
comment on column public.workspace_settings.allow_ai_supporting_images is
  'Explicit opt-in for non-factual AI supporting imagery; false by default.';
