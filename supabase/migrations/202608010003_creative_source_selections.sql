create table public.creative_source_selections (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  creative_strategy_id uuid not null references public.creative_strategies(id) on delete cascade,
  post_id uuid references public.social_posts(id) on delete set null,
  slideshow_id uuid,
  slideshow_slide_id uuid,
  requested_creative_format text not null,
  resolved_creative_format text not null,
  source_type text not null,
  source_id uuid,
  source_url text,
  candidate_score numeric,
  score_breakdown jsonb not null default '{}'::jsonb,
  selected boolean not null default false,
  selection_reason text,
  rejection_reason text,
  fallback_applied boolean not null default false,
  fallback_reason text,
  provider text,
  provider_model text,
  generation_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index creative_source_selections_workspace_idx
  on public.creative_source_selections(workspace_id, created_at desc);
create index creative_source_selections_brand_idx
  on public.creative_source_selections(brand_id, created_at desc);
create index creative_source_selections_strategy_idx
  on public.creative_source_selections(creative_strategy_id, created_at desc);
create index creative_source_selections_post_idx
  on public.creative_source_selections(post_id) where post_id is not null;
create index creative_source_selections_slideshow_idx
  on public.creative_source_selections(slideshow_id) where slideshow_id is not null;
create index creative_source_selections_slide_idx
  on public.creative_source_selections(slideshow_slide_id)
  where slideshow_slide_id is not null;
create index creative_source_selections_selected_idx
  on public.creative_source_selections(workspace_id, selected, created_at desc);
create index creative_source_selections_created_idx
  on public.creative_source_selections(created_at desc);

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
  return new;
end;
$$;

create trigger creative_source_selections_tenant_guard
before insert or update on public.creative_source_selections
for each row execute function public.creative_source_selection_tenant_check();

alter table public.creative_source_selections enable row level security;

create policy creative_source_selections_select_member
on public.creative_source_selections for select
using (public.is_workspace_member(workspace_id));

create policy creative_source_selections_write_editor
on public.creative_source_selections for all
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

comment on table public.creative_source_selections is
  'Auditable selected and policy-significant rejected source candidates for strategy-first creative generation.';
