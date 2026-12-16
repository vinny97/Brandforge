-- Internal B2B Local Outreach Engine (Google Places + Free Website Fetch + Gemini + Brevo)
-- Strictly internal-admin managed (RLS enabled, no public anon/authenticated policies).

create table if not exists public.outreach_campaigns (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  location_query text not null,
  business_category text not null,
  radius_meters integer not null default 8000 check (radius_meters > 0),
  min_rating numeric(2, 1) not null default 4.0 check (min_rating between 0 and 5),
  sender_name text not null default 'BrandForge',
  sender_email text not null default 'hello@brand-forge.online',
  reply_to_email text,
  brevo_list_id integer,
  offer_angle text,
  created_by_user_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.outreach_leads (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid references public.outreach_campaigns(id) on delete set null,
  google_place_id text unique,
  business_name text not null,
  category text,
  address text,
  city text,
  website_url text,
  normalized_domain text,
  phone text,
  google_rating numeric(2, 1),
  google_review_count integer,
  contact_email text,
  discovered_emails text[] not null default '{}',
  mx_verified boolean not null default false,
  website_summary text,
  website_services text[] not null default '{}',
  email_subject text,
  email_body_text text,
  email_body_html text,
  status text not null default 'DISCOVERED' check (
    status in (
      'DISCOVERED',
      'ENRICHED',
      'NO_EMAIL',
      'DRAFT_READY',
      'APPROVED',
      'SENT',
      'FAILED',
      'SKIPPED',
      'UNSUBSCRIBED'
    )
  ),
  brevo_contact_synced boolean not null default false,
  brevo_message_id text,
  sent_at timestamptz,
  error_message text,
  raw_place jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_outreach_leads_campaign_created
  on public.outreach_leads (campaign_id, created_at desc);

create index if not exists idx_outreach_leads_status_created
  on public.outreach_leads (status, created_at desc);

create index if not exists idx_outreach_leads_contact_email_lower
  on public.outreach_leads (lower(contact_email))
  where contact_email is not null;

create index if not exists idx_outreach_leads_domain
  on public.outreach_leads (normalized_domain)
  where normalized_domain is not null;

create or replace function public.touch_outreach_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_outreach_campaigns_updated_at on public.outreach_campaigns;
create trigger trg_outreach_campaigns_updated_at
  before update on public.outreach_campaigns
  for each row
  execute function public.touch_outreach_updated_at();

drop trigger if exists trg_outreach_leads_updated_at on public.outreach_leads;
create trigger trg_outreach_leads_updated_at
  before update on public.outreach_leads
  for each row
  execute function public.touch_outreach_updated_at();

alter table public.outreach_campaigns enable row level security;
alter table public.outreach_leads enable row level security;
