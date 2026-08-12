create table if not exists public.template_provider_cache (
  id uuid primary key default gen_random_uuid(),
  provider text not null check (provider in ('RENDRKIT')),
  provider_template_id text not null,
  normalized_template jsonb not null,
  status text not null check (status in ('DRAFT', 'QA', 'APPROVED', 'ONBOARDING_APPROVED', 'DISABLED')),
  synced_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, provider_template_id)
);

alter table public.template_provider_cache enable row level security;
