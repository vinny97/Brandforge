-- O2: provider-neutral request metadata and tenant integrity for research.
alter table public.business_research_runs
  add column if not exists scan_version text not null default 'business-research-v1',
  add column if not exists page_selection_version text not null default 'legacy-v1';

alter table public.business_research_runs
  add constraint business_research_runs_bounded_page_budget_check
  check (
    (scan_type = 'FAST_SCAN' and pages_requested between 1 and 6)
    or (scan_type = 'DEEP_SCAN' and pages_requested between 1 and 10)
  ) not valid;

alter table public.business_research_runs
  add constraint business_research_runs_requested_pages_within_budget_check
  check (jsonb_array_length(requested_page_urls) <= pages_requested) not valid;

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
  if tg_table_name = 'business_source_records'
    and new.discovered_by_run_id is not null
    and not exists (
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

create or replace function public.business_research_asset_tenant_check()
returns trigger
language plpgsql
as $$
begin
  if not exists (
    select 1 from public.business_research_runs
    where id = new.research_run_id
      and workspace_id = new.workspace_id
      and brand_id = new.brand_id
  ) then
    raise exception 'business_research_asset_tenant_mismatch';
  end if;
  return new;
end;
$$;

drop trigger if exists business_research_runs_tenant_check on public.business_research_runs;
create trigger business_research_runs_tenant_check
before insert or update on public.business_research_runs
for each row execute function public.business_research_run_tenant_check();

drop trigger if exists business_source_records_tenant_check on public.business_source_records;
create trigger business_source_records_tenant_check
before insert or update on public.business_source_records
for each row execute function public.business_research_run_tenant_check();

drop trigger if exists business_research_assets_tenant_check on public.business_research_assets;
create trigger business_research_assets_tenant_check
before insert or update on public.business_research_assets
for each row execute function public.business_research_asset_tenant_check();
