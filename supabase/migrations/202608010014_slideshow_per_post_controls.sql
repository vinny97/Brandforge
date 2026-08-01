alter table public.quick_create_proposals
  add column if not exists visual_preference_override text not null
    default 'workspace_default';

alter table public.quick_create_proposals
  drop constraint if exists quick_create_proposals_visual_preference_override_check,
  add constraint quick_create_proposals_visual_preference_override_check
    check (visual_preference_override in (
      'workspace_default','real_assets','balanced','general_images'
    ));

alter table public.creative_projects
  add column if not exists slideshow_visual_override text not null
    default 'workspace_default';

alter table public.creative_projects
  drop constraint if exists creative_projects_slideshow_visual_override_check,
  add constraint creative_projects_slideshow_visual_override_check
    check (slideshow_visual_override in (
      'workspace_default','real_assets','balanced','general_images'
    ));

alter table public.carousel_slides
  add column if not exists source_preference_override text not null
    default 'automatic';

alter table public.carousel_slides
  drop constraint if exists carousel_slides_source_preference_override_check,
  add constraint carousel_slides_source_preference_override_check
    check (source_preference_override in (
      'automatic','real_asset','website','screenshot','stock','structured','ai'
    ));

comment on column public.quick_create_proposals.visual_preference_override is
  'Customer-selected visual source preference for this slideshow proposal.';
comment on column public.creative_projects.slideshow_visual_override is
  'Immutable per-post visual preference copied from the creation proposal.';
comment on column public.carousel_slides.source_preference_override is
  'Optional customer source request for this individual slide.';
