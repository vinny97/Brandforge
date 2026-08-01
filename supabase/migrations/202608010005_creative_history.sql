create table public.creative_history (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  campaign_id uuid references public.campaigns(id) on delete set null,
  weekly_plan_id uuid references public.autopilot_plans(id) on delete set null,
  post_id uuid not null references public.social_posts(id) on delete cascade,
  platform text not null,
  platform_output_format text not null,
  creative_format text not null,
  narrative_type text,
  template_family text,
  visual_mode text,
  primary_asset_id uuid references public.assets(id) on delete set null,
  asset_ids jsonb not null default '[]'::jsonb
    check (jsonb_typeof(asset_ids) = 'array'),
  visual_subject text,
  content_pillar text,
  hook_style text,
  cta_type text,
  uses_ai_visual boolean not null default false,
  uses_screenshot boolean not null default false,
  uses_website_capture boolean not null default false,
  uses_structured_visual boolean not null default false,
  slide_count integer check (slide_count is null or slide_count between 1 and 20),
  slide_source_mix jsonb,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  unique (post_id)
);

create index creative_history_workspace_created_idx
  on public.creative_history(workspace_id, created_at desc);
create index creative_history_brand_created_idx
  on public.creative_history(brand_id, created_at desc);
create index creative_history_campaign_idx
  on public.creative_history(campaign_id, created_at desc)
  where campaign_id is not null;
create index creative_history_weekly_plan_idx
  on public.creative_history(weekly_plan_id, created_at desc)
  where weekly_plan_id is not null;
create index creative_history_format_idx
  on public.creative_history(workspace_id, platform, creative_format, created_at desc);
create index creative_history_asset_idx
  on public.creative_history(primary_asset_id, created_at desc)
  where primary_asset_id is not null;

create or replace function public.creative_history_tenant_check()
returns trigger language plpgsql set search_path = public as $$
begin
  if not exists (
    select 1 from public.brands brand
    where brand.id = new.brand_id and brand.workspace_id = new.workspace_id
  ) then
    raise exception 'creative_history_brand_tenant_mismatch';
  end if;
  if not exists (
    select 1 from public.social_posts post
    where post.id = new.post_id and post.workspace_id = new.workspace_id
  ) then
    raise exception 'creative_history_post_tenant_mismatch';
  end if;
  if new.weekly_plan_id is not null and not exists (
    select 1 from public.autopilot_plans plan
    where plan.id = new.weekly_plan_id
      and plan.workspace_id = new.workspace_id
      and plan.brand_id = new.brand_id
  ) then
    raise exception 'creative_history_plan_tenant_mismatch';
  end if;
  return new;
end;
$$;

create trigger creative_history_tenant_guard
before insert or update on public.creative_history
for each row execute function public.creative_history_tenant_check();

alter table public.creative_history enable row level security;

create policy creative_history_select_member on public.creative_history
for select using (public.is_workspace_member(workspace_id));

create policy creative_history_write_editor on public.creative_history
for all using (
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

comment on table public.creative_history is
  'Shared cross-pipeline memory for creative format, source, narrative, hook, CTA, AI, screenshot and slideshow variety.';
