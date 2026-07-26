-- Website Intelligence Engine v1.
-- Ingestion and review tables only; approved data is imported into the
-- existing Brand Knowledge and products_services tables.

create type public.website_connection_status as enum (
  'PENDING', 'SCANNING', 'COMPLETED', 'FAILED'
);
create type public.website_page_type as enum (
  'HOME', 'ABOUT', 'PRODUCTS', 'SERVICES', 'MENU', 'BLOG', 'FAQ', 'CONTACT',
  'OTHER'
);
create type public.discovery_status as enum (
  'PENDING', 'APPROVED', 'REJECTED'
);
create type public.discovered_knowledge_type as enum (
  'BUSINESS_PROFILE', 'PRODUCT', 'SERVICE', 'AUDIENCE', 'BRAND_STYLE', 'CTA',
  'DESCRIPTION'
);
create type public.discovered_asset_type as enum (
  'LOGO', 'PRODUCT_IMAGE', 'LIFESTYLE_IMAGE', 'HERO_IMAGE', 'OTHER'
);

create table public.website_connections (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  url text not null check (char_length(url) between 8 and 2048),
  status public.website_connection_status not null default 'PENDING',
  last_scanned_at timestamptz,
  next_scan_at timestamptz,
  pages_crawled integer not null default 0 check (pages_crawled >= 0),
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (brand_id, url)
);
create index website_connections_brand_idx
  on public.website_connections(brand_id, updated_at desc);

create table public.website_pages (
  id uuid primary key default gen_random_uuid(),
  connection_id uuid not null references public.website_connections(id) on delete cascade,
  url text not null check (char_length(url) between 8 and 2048),
  title text check (title is null or char_length(title) <= 300),
  page_type public.website_page_type not null default 'OTHER',
  content text not null default '',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (connection_id, url)
);
create index website_pages_connection_idx
  on public.website_pages(connection_id, page_type);

create table public.discovered_brand_knowledge (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  connection_id uuid references public.website_connections(id) on delete cascade,
  knowledge_type public.discovered_knowledge_type not null,
  data jsonb not null,
  source_url text not null,
  status public.discovery_status not null default 'PENDING',
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by_user_id uuid references auth.users(id) on delete set null
);
create index discovered_brand_knowledge_review_idx
  on public.discovered_brand_knowledge(brand_id, status, created_at desc);

create table public.discovered_products (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  connection_id uuid references public.website_connections(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 200),
  description text check (description is null or char_length(description) <= 2000),
  category text check (category is null or char_length(category) <= 160),
  image_url text,
  source_url text not null,
  status public.discovery_status not null default 'PENDING',
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by_user_id uuid references auth.users(id) on delete set null
);
create unique index discovered_products_scan_name_idx
  on public.discovered_products(connection_id, lower(name));
create index discovered_products_review_idx
  on public.discovered_products(brand_id, status, created_at desc);

create table public.discovered_brand_assets (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  connection_id uuid references public.website_connections(id) on delete cascade,
  asset_url text not null,
  asset_url_hash text not null,
  asset_type public.discovered_asset_type not null default 'OTHER',
  source_url text not null,
  status public.discovery_status not null default 'PENDING',
  imported_asset_id uuid references public.assets(id) on delete set null,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by_user_id uuid references auth.users(id) on delete set null,
  unique (brand_id, asset_url_hash)
);
create index discovered_brand_assets_review_idx
  on public.discovered_brand_assets(brand_id, status, created_at desc);

create trigger website_connections_set_updated_at
  before update on public.website_connections
  for each row execute function public.set_updated_at();

alter table public.website_connections enable row level security;
alter table public.website_pages enable row level security;
alter table public.discovered_brand_knowledge enable row level security;
alter table public.discovered_products enable row level security;
alter table public.discovered_brand_assets enable row level security;

create policy website_connections_select_editor
  on public.website_connections for select using (
    exists (
      select 1 from public.brands b where b.id = brand_id
      and public.has_workspace_role(
        b.workspace_id, array['OWNER','ADMIN','EDITOR']::public.workspace_role[]
      )
    )
  );
create policy website_connections_write_admin
  on public.website_connections for all using (
    exists (
      select 1 from public.brands b where b.id = brand_id
      and public.has_workspace_role(
        b.workspace_id, array['OWNER','ADMIN']::public.workspace_role[]
      )
    )
  ) with check (
    exists (
      select 1 from public.brands b where b.id = brand_id
      and public.has_workspace_role(
        b.workspace_id, array['OWNER','ADMIN']::public.workspace_role[]
      )
    )
  );

create policy website_pages_select_editor
  on public.website_pages for select using (
    exists (
      select 1 from public.website_connections c
      join public.brands b on b.id = c.brand_id
      where c.id = connection_id
      and public.has_workspace_role(
        b.workspace_id, array['OWNER','ADMIN','EDITOR']::public.workspace_role[]
      )
    )
  );
create policy website_pages_write_admin
  on public.website_pages for all using (
    exists (
      select 1 from public.website_connections c
      join public.brands b on b.id = c.brand_id
      where c.id = connection_id
      and public.has_workspace_role(
        b.workspace_id, array['OWNER','ADMIN']::public.workspace_role[]
      )
    )
  ) with check (
    exists (
      select 1 from public.website_connections c
      join public.brands b on b.id = c.brand_id
      where c.id = connection_id
      and public.has_workspace_role(
        b.workspace_id, array['OWNER','ADMIN']::public.workspace_role[]
      )
    )
  );

do $$ declare table_name text; begin
  foreach table_name in array array[
    'discovered_brand_knowledge', 'discovered_products',
    'discovered_brand_assets'
  ]
  loop
    execute format(
      'create policy %I_select_editor on public.%I for select using (
        exists (
          select 1 from public.brands b where b.id = brand_id
          and public.has_workspace_role(
            b.workspace_id,
            array[''OWNER'',''ADMIN'',''EDITOR'']::public.workspace_role[]
          )
        )
      )', table_name, table_name
    );
    execute format(
      'create policy %I_write_admin on public.%I for all using (
        exists (
          select 1 from public.brands b where b.id = brand_id
          and public.has_workspace_role(
            b.workspace_id, array[''OWNER'',''ADMIN'']::public.workspace_role[]
          )
        )
      ) with check (
        exists (
          select 1 from public.brands b where b.id = brand_id
          and public.has_workspace_role(
            b.workspace_id, array[''OWNER'',''ADMIN'']::public.workspace_role[]
          )
        )
      )', table_name, table_name
    );
  end loop;
end $$;
