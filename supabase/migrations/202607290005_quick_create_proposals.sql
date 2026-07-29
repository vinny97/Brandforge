create table public.quick_create_proposals (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  created_by_user_id uuid not null references auth.users(id),
  source text not null check (
    source in ('HEADER','HOME','CALENDAR','POSTS','IDEAS','CAMPAIGN','OPPORTUNITY')
  ),
  prompt text not null check (char_length(prompt) between 3 and 500),
  platform text not null default 'INSTAGRAM',
  requested_format text not null,
  output_format public.output_format not null,
  selected_asset_ids uuid[] not null default '{}',
  recommended_asset_ids uuid[] not null default '{}',
  creative_brief jsonb not null,
  template_id text not null,
  template_version integer not null check (template_version > 0),
  production_style text not null default 'BRANDFORGE_DESIGN',
  estimated_credits integer not null check (estimated_credits >= 0),
  approval_required boolean not null default true,
  context jsonb not null default '{}'::jsonb,
  status text not null default 'ACTIVE' check (
    status in ('ACTIVE','CONSUMED','EXPIRED')
  ),
  project_id uuid references public.creative_projects(id) on delete set null,
  generation_job_id uuid references public.generation_jobs(id) on delete set null,
  expires_at timestamptz not null default (now() + interval '24 hours'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index quick_create_proposals_workspace_idx
  on public.quick_create_proposals(workspace_id, created_at desc);
create index quick_create_proposals_active_idx
  on public.quick_create_proposals(workspace_id, status, expires_at);

create trigger quick_create_proposals_set_updated_at
  before update on public.quick_create_proposals
  for each row execute function public.set_updated_at();

alter table public.quick_create_proposals enable row level security;

create policy quick_create_proposals_select_member
  on public.quick_create_proposals for select
  using (public.is_workspace_member(workspace_id));

create policy quick_create_proposals_write_editor
  on public.quick_create_proposals for all
  using (
    public.has_workspace_role(
      workspace_id,
      array['OWNER','ADMIN','EDITOR']::public.workspace_role[]
    )
  )
  with check (
    public.has_workspace_role(
      workspace_id,
      array['OWNER','ADMIN','EDITOR']::public.workspace_role[]
    )
  );
