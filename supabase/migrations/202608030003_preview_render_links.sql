-- Links keep onboarding content as the customer-facing access layer while
-- reusing the normal creative project, renderer and approval infrastructure.
alter table public.onboarding_preview_items
  add column if not exists project_id uuid references public.creative_projects(id) on delete set null,
  add column if not exists creative_version_id uuid references public.creative_versions(id) on delete set null;

create unique index if not exists onboarding_preview_items_project_unique
  on public.onboarding_preview_items(project_id)
  where project_id is not null;
