alter type public.asset_source add value if not exists 'DERIVED';

create table if not exists public.asset_variations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  source_asset_id uuid not null references public.assets(id) on delete restrict,
  source_asset_ids uuid[] not null default '{}',
  created_asset_id uuid not null unique references public.assets(id) on delete cascade,
  transformation_type text not null check (transformation_type in (
    'crop', 'zoom', 'background_blur', 'browser_frame', 'device_frame',
    'annotation', 'branded_backdrop', 'collage', 'split_comparison', 'detail_focus'
  )),
  transformation_parameters jsonb not null default '{}'::jsonb,
  crop_coordinates jsonb,
  generated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists asset_variations_source_idx
  on public.asset_variations(brand_id, source_asset_id, created_at desc);

alter table public.asset_variations enable row level security;
create policy asset_variations_select_member
  on public.asset_variations for select
  using (public.is_workspace_member(workspace_id));
create policy asset_variations_write_editor
  on public.asset_variations for all
  using (public.has_workspace_role(workspace_id, array['OWNER','ADMIN','EDITOR']::public.workspace_role[]))
  with check (public.has_workspace_role(workspace_id, array['OWNER','ADMIN','EDITOR']::public.workspace_role[]));

create or replace function public.enforce_workspace_brand_tenant()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if not exists (
    select 1
    from public.brands brand
    where brand.id = new.brand_id
      and brand.workspace_id = new.workspace_id
  ) then
    raise exception 'workspace_brand_tenant_mismatch';
  end if;
  return new;
end;
$$;

create trigger asset_variations_tenant_check
before insert or update on public.asset_variations
for each row execute function public.enforce_workspace_brand_tenant();
