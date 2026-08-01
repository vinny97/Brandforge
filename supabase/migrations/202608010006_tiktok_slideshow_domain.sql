alter table public.creative_projects
  drop constraint if exists creative_projects_creative_type_check;

alter table public.creative_projects
  add constraint creative_projects_creative_type_check
  check (creative_type in (
    'IMAGE_POST','STORY','CAROUSEL','TIKTOK_SLIDESHOW','SHORT_REEL',
    'ANIMATED_STORY','TEXT_POST'
  ));

alter table public.creative_projects
  add column if not exists platform_output_format text;

update public.creative_projects
set platform_output_format = case
  when creative_type = 'TIKTOK_SLIDESHOW' then 'tiktok_slideshow'
  when creative_type = 'CAROUSEL' then 'instagram_carousel'
  when creative_type in ('SHORT_REEL','ANIMATED_STORY') then 'reel'
  when creative_type = 'TEXT_POST' then 'text_post'
  else 'single_image'
end
where platform_output_format is null;

alter table public.creative_projects
  alter column platform_output_format set default 'single_image',
  alter column platform_output_format set not null,
  drop constraint if exists creative_projects_platform_output_format_check;

alter table public.creative_projects
  add constraint creative_projects_platform_output_format_check
  check (platform_output_format in (
    'single_image','instagram_carousel','tiktok_slideshow','reel','text_post'
  ));

alter table public.creative_versions
  add column if not exists multi_slide_config jsonb not null default '{}'::jsonb
  check (jsonb_typeof(multi_slide_config) = 'object');

alter table public.carousel_slides
  add column if not exists platform_output_format text not null default 'instagram_carousel',
  add column if not exists role text,
  add column if not exists visual_intent text,
  add column if not exists requested_source_types jsonb not null default '[]'::jsonb,
  add column if not exists selected_source_type text,
  add column if not exists source_generation_id uuid references public.generation_jobs(id) on delete set null,
  add column if not exists text_position text not null default 'middle',
  add column if not exists layout_id text,
  add column if not exists template_family text,
  add column if not exists status text not null default 'draft',
  add column if not exists evidence_json jsonb not null default '[]'::jsonb,
  add column if not exists metadata jsonb not null default '{}'::jsonb;

alter table public.carousel_slides
  drop constraint if exists carousel_slides_platform_output_format_check,
  drop constraint if exists carousel_slides_role_check,
  drop constraint if exists carousel_slides_requested_source_types_check,
  drop constraint if exists carousel_slides_text_position_check,
  drop constraint if exists carousel_slides_status_check,
  drop constraint if exists carousel_slides_evidence_json_check,
  drop constraint if exists carousel_slides_metadata_check;

alter table public.carousel_slides
  add constraint carousel_slides_platform_output_format_check
    check (platform_output_format in ('instagram_carousel','tiktok_slideshow')),
  add constraint carousel_slides_role_check
    check (role is null or role in (
      'hook','problem','agitation','insight','solution','demonstration','proof','cta'
    )),
  add constraint carousel_slides_requested_source_types_check
    check (jsonb_typeof(requested_source_types) = 'array'),
  add constraint carousel_slides_text_position_check
    check (text_position in ('top','middle','bottom')),
  add constraint carousel_slides_status_check
    check (status in ('draft','source_pending','source_ready','rendered','failed')),
  add constraint carousel_slides_evidence_json_check
    check (jsonb_typeof(evidence_json) = 'array'),
  add constraint carousel_slides_metadata_check
    check (jsonb_typeof(metadata) = 'object');

create index if not exists carousel_slides_platform_idx
  on public.carousel_slides(platform_output_format, creative_version_id, slide_number);

comment on column public.creative_projects.platform_output_format is
  'Rendered platform product format. Customer-facing tiktok_slideshow label is TikTok Slideshow.';
comment on column public.creative_versions.multi_slide_config is
  'Shared slideshow-level narrative, cover, caption, music and approval configuration.';
