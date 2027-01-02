create table public.shopify_connections (
  workspace_id uuid primary key references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  composio_account_id text not null,
  status text not null check (status in ('PENDING','ACTIVE')),
  updated_at timestamptz not null default now()
);
alter table public.shopify_connections enable row level security;
revoke all on public.shopify_connections from anon, authenticated;
grant all on public.shopify_connections to service_role;
