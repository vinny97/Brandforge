-- Pre-launch waitlist signups for BrandForge Founding Member early access.
-- All reads/writes are performed server-side via the service role client;
-- RLS is enabled with no anon/authenticated policies to protect subscriber emails.

create table if not exists public.launch_waitlist (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  email_normalized text generated always as (lower(trim(email))) stored,
  website_url text,
  business_name text,
  source text not null default 'waitlist_page',
  status text not null default 'pending' check (
    status in ('pending', 'invited', 'converted', 'unsubscribed')
  ),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists idx_launch_waitlist_email_normalized_unique
  on public.launch_waitlist (email_normalized);

create index if not exists idx_launch_waitlist_status_created
  on public.launch_waitlist (status, created_at desc);

alter table public.launch_waitlist enable row level security;
