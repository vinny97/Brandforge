-- Keep source-specific checks out of the research-run trigger. A trigger's
-- NEW record only has fields from its own table.
create or replace function public.business_research_run_tenant_check()
returns trigger
language plpgsql
as $$
begin
  if not exists (
    select 1 from public.brands
    where id = new.brand_id and workspace_id = new.workspace_id
  ) then
    raise exception 'business_research_brand_tenant_mismatch';
  end if;
  return new;
end;
$$;

create or replace function public.business_source_record_tenant_check()
returns trigger
language plpgsql
as $$
begin
  if not exists (
    select 1 from public.brands
    where id = new.brand_id and workspace_id = new.workspace_id
  ) then
    raise exception 'business_research_brand_tenant_mismatch';
  end if;
  if new.discovered_by_run_id is not null and not exists (
    select 1 from public.business_research_runs
    where id = new.discovered_by_run_id
      and workspace_id = new.workspace_id
      and brand_id = new.brand_id
  ) then
    raise exception 'business_source_run_tenant_mismatch';
  end if;
  return new;
end;
$$;

drop trigger if exists business_source_records_tenant_check on public.business_source_records;
create trigger business_source_records_tenant_check
before insert or update on public.business_source_records
for each row execute function public.business_source_record_tenant_check();
