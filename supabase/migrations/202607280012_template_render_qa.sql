create table public.template_render_qa_results (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  creative_version_id uuid references public.creative_versions(id) on delete set null,
  template_id text not null,
  template_version integer not null check (template_version > 0),
  render_metadata jsonb not null,
  passed boolean not null,
  score numeric(5,2) not null check (score between 0 and 100),
  issues jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index template_render_qa_results_brand_idx
  on public.template_render_qa_results (brand_id, created_at desc);
create index template_render_qa_results_version_idx
  on public.template_render_qa_results (creative_version_id, created_at desc)
  where creative_version_id is not null;

alter table public.template_render_qa_results enable row level security;

create policy template_render_qa_results_select_member
on public.template_render_qa_results
for select using (public.is_workspace_member(workspace_id));
