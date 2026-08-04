-- creative_intelligence_source_tenant_check is shared by creative_sources and
-- discovered_creatives. On creative_sources inserts, evaluating
--   tg_table_name = 'discovered_creatives' and ... new.source_id ...
-- still resolves new.source_id against the creative_sources row type and raises
-- 42703 (record "new" has no field "source_id"). Nest source_id access so it
-- only runs when the trigger fires on discovered_creatives.
create or replace function public.creative_intelligence_source_tenant_check()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.brands brand
    where brand.id = new.brand_id and brand.workspace_id = new.workspace_id
  ) then
    raise exception 'creative_intelligence_brand_tenant_mismatch';
  end if;

  if tg_table_name = 'discovered_creatives' then
    if not exists (
      select 1 from public.creative_sources source
      where source.id = new.source_id
        and source.workspace_id = new.workspace_id
        and source.brand_id = new.brand_id
    ) then
      raise exception 'discovered_creative_source_tenant_mismatch';
    end if;
  end if;

  return new;
end;
$$;

-- Same pattern for originality_checks vs creative_pattern_usages: only
-- originality_checks has source_creative_id.
create or replace function public.creative_intelligence_usage_tenant_check()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.brands brand
    where brand.id = new.brand_id and brand.workspace_id = new.workspace_id
  ) then
    raise exception 'creative_intelligence_brand_tenant_mismatch';
  end if;

  if new.project_id is not null and not exists (
    select 1 from public.creative_projects project
    where project.id = new.project_id
      and project.workspace_id = new.workspace_id
      and project.brand_id = new.brand_id
  ) then
    raise exception 'creative_intelligence_project_tenant_mismatch';
  end if;

  if tg_table_name = 'originality_checks' then
    if new.source_creative_id is not null and not exists (
      select 1 from public.discovered_creatives creative
      where creative.id = new.source_creative_id
        and creative.workspace_id = new.workspace_id
        and creative.brand_id = new.brand_id
    ) then
      raise exception 'originality_check_source_tenant_mismatch';
    end if;
  end if;

  return new;
end;
$$;
