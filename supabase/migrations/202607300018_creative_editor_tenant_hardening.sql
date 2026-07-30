-- Final editor tenant hardening: a recorded version must belong to the run's project.
create or replace function public.creative_editor_test_run_tenant_check()
returns trigger language plpgsql as $$
begin
  if not exists (
    select 1 from public.internal_test_workspaces workspace
    where workspace.id = new.internal_test_workspace_id
      and workspace.workspace_id = new.workspace_id
      and workspace.brand_id = new.brand_id
  ) then raise exception 'creative_editor_test_run_tenant_mismatch'; end if;

  if not exists (
    select 1 from public.creative_projects project
    where project.id = new.project_id
      and project.workspace_id = new.workspace_id
      and project.brand_id = new.brand_id
  ) then raise exception 'creative_editor_test_run_project_mismatch'; end if;

  if new.creative_version_id is not null and not exists (
    select 1 from public.creative_versions version
    where version.id = new.creative_version_id
      and version.project_id = new.project_id
  ) then raise exception 'creative_editor_test_run_version_mismatch'; end if;

  return new;
end $$;
