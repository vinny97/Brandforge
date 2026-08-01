create table if not exists public.stock_assets (
  id uuid primary key default gen_random_uuid(),
  provider text not null check (provider in ('pexels', 'paid_provider')),
  provider_asset_id text not null,
  photographer_name text,
  photographer_url text,
  provider_page_url text,
  licence_name text not null,
  licence_url text,
  terms_version text,
  original_asset_url text not null,
  retrieved_at timestamptz not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(provider, provider_asset_id)
);

create table if not exists public.stock_asset_usages (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  stock_asset_id uuid not null references public.stock_assets(id) on delete restrict,
  slideshow_id uuid references public.tiktok_slideshows(id) on delete set null,
  slideshow_slide_id uuid references public.tiktok_slideshow_slides(id) on delete set null,
  intended_usage text not null check (intended_usage in (
    'hook', 'background', 'conceptual_support', 'educational_support', 'lifestyle_context'
  )),
  registered_use_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists stock_asset_usages_workspace_recent_idx
  on public.stock_asset_usages(workspace_id, created_at desc);
create index if not exists stock_asset_usages_brand_asset_idx
  on public.stock_asset_usages(brand_id, stock_asset_id, created_at desc);

alter table public.stock_assets enable row level security;
alter table public.stock_asset_usages enable row level security;
create policy stock_assets_select_authenticated
  on public.stock_assets for select to authenticated using (true);
create policy stock_asset_usages_select_member
  on public.stock_asset_usages for select
  using (public.is_workspace_member(workspace_id));
create policy stock_asset_usages_write_editor
  on public.stock_asset_usages for all
  using (public.has_workspace_role(workspace_id, array['OWNER','ADMIN','EDITOR']::public.workspace_role[]))
  with check (public.has_workspace_role(workspace_id, array['OWNER','ADMIN','EDITOR']::public.workspace_role[]));

create trigger stock_assets_set_updated_at
  before update on public.stock_assets
  for each row execute function public.set_updated_at();
create trigger stock_asset_usages_tenant_check
  before insert or update on public.stock_asset_usages
  for each row execute function public.enforce_workspace_brand_tenant();
