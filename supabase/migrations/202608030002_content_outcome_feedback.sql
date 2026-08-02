-- Customer-reported post outcomes are learning signals, not source evidence.
-- They remain scoped to one brand and require repeated, consistent reports
-- before the strategy engine uses them to influence a future recommendation.

create table public.content_outcome_feedback (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  social_post_id uuid not null unique references public.social_posts(id) on delete cascade,
  project_id uuid not null references public.creative_projects(id) on delete cascade,
  creative_version_id uuid not null references public.creative_versions(id) on delete cascade,
  outcome text not null check (outcome in ('OUTPERFORMED', 'ON_TARGET', 'UNDERPERFORMED')),
  metrics jsonb not null default '{}'::jsonb check (jsonb_typeof(metrics) = 'object'),
  notes text check (notes is null or char_length(notes) <= 1000),
  content_goal text,
  content_pillar text,
  creative_format text,
  template_key text,
  recorded_by_user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index content_outcome_feedback_brand_created_idx
  on public.content_outcome_feedback(brand_id, created_at desc);
create index content_outcome_feedback_brand_format_idx
  on public.content_outcome_feedback(brand_id, creative_format, created_at desc)
  where creative_format is not null;
create index content_outcome_feedback_brand_pillar_idx
  on public.content_outcome_feedback(brand_id, content_pillar, created_at desc)
  where content_pillar is not null;

create trigger content_outcome_feedback_set_updated_at
before update on public.content_outcome_feedback
for each row execute function public.set_updated_at();

create or replace function public.content_outcome_feedback_tenant_check()
returns trigger language plpgsql set search_path = public as $$
begin
  if not exists (
    select 1 from public.creative_projects project
    where project.id = new.project_id
      and project.workspace_id = new.workspace_id
      and project.brand_id = new.brand_id
  ) then
    raise exception 'content_outcome_feedback_project_tenant_mismatch';
  end if;
  if not exists (
    select 1 from public.social_posts post
    where post.id = new.social_post_id
      and post.workspace_id = new.workspace_id
      and post.project_id = new.project_id
      and post.version_id = new.creative_version_id
  ) then
    raise exception 'content_outcome_feedback_post_tenant_mismatch';
  end if;
  return new;
end;
$$;

create trigger content_outcome_feedback_tenant_guard
before insert or update on public.content_outcome_feedback
for each row execute function public.content_outcome_feedback_tenant_check();

alter table public.content_outcome_feedback enable row level security;

create policy content_outcome_feedback_select_member
on public.content_outcome_feedback for select
using (public.is_workspace_member(workspace_id));

create policy content_outcome_feedback_write_editor
on public.content_outcome_feedback for all
using (public.has_workspace_role(
  workspace_id, array['OWNER','ADMIN','EDITOR']::public.workspace_role[]
)) with check (public.has_workspace_role(
  workspace_id, array['OWNER','ADMIN','EDITOR']::public.workspace_role[]
));

comment on table public.content_outcome_feedback is
  'Customer-reported outcomes for published content. Repeated signals can guide future format and pillar recommendations.';
