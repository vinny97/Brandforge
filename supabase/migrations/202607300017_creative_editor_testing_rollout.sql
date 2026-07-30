-- E9: internal qualification, controlled testing and safe editor observability.
create table public.creative_editor_template_qualifications (
  template_id text not null,
  template_version integer not null,
  status text not null check (status in ('NOT_STARTED','IN_PROGRESS','QUALIFIED','REJECTED')),
  document_schema_version integer,
  qualified_formats text[] not null default '{}',
  notes text,
  evidence jsonb not null default '{}'::jsonb,
  qualified_by uuid references auth.users(id) on delete set null,
  qualified_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (template_id, template_version)
);

create table public.creative_editor_test_runs (
  id uuid primary key default gen_random_uuid(),
  internal_test_workspace_id uuid not null references public.internal_test_workspaces(id) on delete restrict,
  workspace_id uuid not null references public.workspaces(id) on delete restrict,
  brand_id uuid not null references public.brands(id) on delete restrict,
  project_id uuid not null references public.creative_projects(id) on delete restrict,
  creative_version_id uuid references public.creative_versions(id) on delete set null,
  template_id text,
  output_format text,
  creative_type text,
  status text not null default 'IN_PROGRESS' check (status in ('IN_PROGRESS','COMPLETE','BLOCKED')),
  outcome text check (outcome in ('PREFERRED','USABLE','NEEDS_WORK','UNUSABLE')),
  notes text,
  diagnostics jsonb not null default '{}'::jsonb,
  created_by uuid not null references auth.users(id) on delete restrict,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index creative_editor_test_runs_workspace_idx on public.creative_editor_test_runs(internal_test_workspace_id, created_at desc);

create or replace function public.creative_editor_test_run_tenant_check() returns trigger language plpgsql as $$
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
  return new;
end $$;
create trigger creative_editor_test_runs_tenant_check before insert or update on public.creative_editor_test_runs
for each row execute function public.creative_editor_test_run_tenant_check();

create table public.creative_editor_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid references public.brands(id) on delete set null,
  project_id uuid references public.creative_projects(id) on delete set null,
  document_id uuid references public.editable_creative_documents(id) on delete set null,
  creative_version_id uuid references public.creative_versions(id) on delete set null,
  event_type text not null check (event_type in (
    'creative_editor_opened','creative_editor_closed','creative_layer_selected','creative_layer_moved','creative_layer_resized','creative_text_updated','creative_image_replaced','creative_crop_updated','creative_autosave_started','creative_autosave_completed','creative_autosave_failed','creative_conflict_detected','creative_undo','creative_redo','creative_reset','creative_save_started','creative_version_saved','creative_render_failed','creative_qa_failed','creative_chat_instruction_sent','creative_chat_plan_applied','localized_edit_started','localized_edit_completed','localized_edit_failed','creative_version_selected_for_post'
  )),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index creative_editor_events_workspace_idx on public.creative_editor_events(workspace_id, created_at desc);

create trigger creative_editor_template_qualifications_set_updated_at before update on public.creative_editor_template_qualifications for each row execute function public.set_updated_at();
create trigger creative_editor_test_runs_set_updated_at before update on public.creative_editor_test_runs for each row execute function public.set_updated_at();

alter table public.creative_editor_template_qualifications enable row level security;
alter table public.creative_editor_test_runs enable row level security;
alter table public.creative_editor_events enable row level security;
-- Internal testing and telemetry writes are server-only; no client policies.
