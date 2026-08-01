-- Repair production migration history: version 202607310001 was previously
-- recorded against a different migration, leaving this foundation absent.
-- Keep the original migration immutable and apply its schema under a new,
-- unique version instead.
create table public.creative_strategies (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete restrict,
  brand_id uuid not null references public.brands(id) on delete restrict,
  project_id uuid not null references public.creative_projects(id) on delete cascade,
  campaign_id uuid references public.campaigns(id) on delete set null,
  version integer not null default 1 check (version > 0),
  content_goal text not null check (content_goal in (
    'educate', 'demonstrate', 'build_trust', 'announce', 'convert', 'entertain', 'engage'
  )),
  creative_format text not null check (creative_format in (
    'asset_led', 'product_screenshot', 'website_capture', 'screenshot_walkthrough',
    'comparison', 'before_after', 'checklist', 'process', 'data_visual', 'quote_proof',
    'carousel_story', 'ai_supporting_visual', 'typography', 'text_only'
  )),
  content_pillar text not null,
  visual_subject text not null,
  visual_concept text not null,
  strategy_json jsonb not null check (jsonb_typeof(strategy_json) = 'object'),
  confidence numeric not null check (confidence >= 0 and confidence <= 1),
  status text not null default 'SHADOW_GENERATED' check (status in ('SHADOW_GENERATED', 'GENERATED', 'REJECTED')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, version)
);

create index creative_strategies_workspace_created_idx
  on public.creative_strategies(workspace_id, created_at desc);
create index creative_strategies_brand_created_idx
  on public.creative_strategies(brand_id, created_at desc);
create index creative_strategies_campaign_created_idx
  on public.creative_strategies(campaign_id, created_at desc)
  where campaign_id is not null;
create index creative_strategies_format_created_idx
  on public.creative_strategies(creative_format, created_at desc);

create or replace function public.creative_strategy_tenant_check()
returns trigger language plpgsql set search_path = public as $$
begin
  if not exists (
    select 1 from public.brands b
    where b.id = new.brand_id and b.workspace_id = new.workspace_id
  ) then
    raise exception 'creative_strategy_brand_tenant_mismatch';
  end if;
  if not exists (
    select 1 from public.creative_projects p
    where p.id = new.project_id
      and p.workspace_id = new.workspace_id
      and p.brand_id = new.brand_id
      and (new.campaign_id is null or p.campaign_id = new.campaign_id)
  ) then
    raise exception 'creative_strategy_project_tenant_mismatch';
  end if;
  return new;
end;
$$;

create trigger creative_strategies_tenant_guard
before insert or update on public.creative_strategies
for each row execute function public.creative_strategy_tenant_check();

create trigger creative_strategies_set_updated_at
before update on public.creative_strategies
for each row execute function public.set_updated_at();

alter table public.creative_strategies enable row level security;

create policy creative_strategies_select_member on public.creative_strategies
for select using (public.is_workspace_member(workspace_id));

create policy creative_strategies_write_editor on public.creative_strategies
for all using (public.has_workspace_role(workspace_id, array['OWNER','ADMIN','EDITOR']::public.workspace_role[]))
with check (public.has_workspace_role(workspace_id, array['OWNER','ADMIN','EDITOR']::public.workspace_role[]));

comment on table public.creative_strategies is 'Auditable creative-format, evidence and AI-use decisions; initially populated in shadow mode.';
