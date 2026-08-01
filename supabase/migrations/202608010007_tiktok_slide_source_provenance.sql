alter table public.creative_source_selections
  drop constraint if exists creative_source_selections_slideshow_id_fkey,
  drop constraint if exists creative_source_selections_slideshow_slide_id_fkey;

alter table public.creative_source_selections
  add constraint creative_source_selections_slideshow_id_fkey
    foreign key (slideshow_id)
    references public.creative_versions(id)
    on delete cascade,
  add constraint creative_source_selections_slideshow_slide_id_fkey
    foreign key (slideshow_slide_id)
    references public.carousel_slides(id)
    on delete cascade;

create or replace function public.creative_source_selection_tenant_check()
returns trigger language plpgsql set search_path = public as $$
begin
  if not exists (
    select 1 from public.creative_strategies strategy
    where strategy.id = new.creative_strategy_id
      and strategy.workspace_id = new.workspace_id
      and strategy.brand_id = new.brand_id
  ) then
    raise exception 'creative_source_selection_strategy_tenant_mismatch';
  end if;
  if new.post_id is not null and not exists (
    select 1 from public.social_posts post
    where post.id = new.post_id and post.workspace_id = new.workspace_id
  ) then
    raise exception 'creative_source_selection_post_tenant_mismatch';
  end if;
  if new.slideshow_id is not null and not exists (
    select 1
    from public.creative_versions version
    join public.creative_projects project on project.id = version.project_id
    where version.id = new.slideshow_id
      and project.workspace_id = new.workspace_id
      and project.brand_id = new.brand_id
  ) then
    raise exception 'creative_source_selection_slideshow_tenant_mismatch';
  end if;
  if new.slideshow_slide_id is not null and not exists (
    select 1
    from public.carousel_slides slide
    join public.creative_versions version on version.id = slide.creative_version_id
    join public.creative_projects project on project.id = version.project_id
    where slide.id = new.slideshow_slide_id
      and project.workspace_id = new.workspace_id
      and project.brand_id = new.brand_id
      and (new.slideshow_id is null or version.id = new.slideshow_id)
  ) then
    raise exception 'creative_source_selection_slide_tenant_mismatch';
  end if;
  return new;
end;
$$;

comment on column public.creative_source_selections.slideshow_id is
  'Creative version that owns a multi-slide output.';
comment on column public.creative_source_selections.slideshow_slide_id is
  'Individual shared carousel slide whose source candidates were resolved.';
