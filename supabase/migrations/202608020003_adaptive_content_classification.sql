-- Adaptive Content Intelligence, Phase A2.
-- Classification is proposed from verified sources and only becomes canonical
-- when a customer or workspace administrator confirms it.

create table public.brand_content_classifications (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null unique references public.brands(id) on delete cascade,
  business_model text not null check (business_model in (
    'saas', 'ecommerce', 'local_service', 'professional_service',
    'hospitality', 'health_wellness', 'agency', 'creator', 'retail',
    'marketplace', 'subscription', 'other'
  )),
  business_model_confidence numeric not null check (business_model_confidence >= 0 and business_model_confidence <= 1),
  industry text,
  industry_confidence numeric check (industry_confidence is null or (industry_confidence >= 0 and industry_confidence <= 1)),
  characteristics text[] not null default '{}',
  classification_source text not null check (classification_source in (
    'WEBSITE_SCAN', 'ONBOARDING_INPUT', 'CUSTOMER_CONFIRMED', 'ADMIN_OVERRIDE', 'MANUAL'
  )),
  classification_reasoning_summary text not null check (char_length(classification_reasoning_summary) between 1 and 1000),
  source_evidence jsonb not null default '[]'::jsonb check (jsonb_typeof(source_evidence) = 'array'),
  customer_confirmed boolean not null default false,
  confirmed_at timestamptz,
  confirmed_by_user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((customer_confirmed and confirmed_at is not null) or not customer_confirmed)
);

create index brand_content_classifications_workspace_idx
  on public.brand_content_classifications(workspace_id, updated_at desc);
create index brand_content_classifications_model_idx
  on public.brand_content_classifications(workspace_id, business_model, customer_confirmed);
create index brand_content_classifications_characteristics_idx
  on public.brand_content_classifications using gin(characteristics);

create trigger brand_content_classifications_set_updated_at
before update on public.brand_content_classifications
for each row execute function public.set_updated_at();

create or replace function public.brand_content_classification_tenant_check()
returns trigger language plpgsql set search_path = public as $$
begin
  if not exists (
    select 1 from public.brands b
    where b.id = new.brand_id and b.workspace_id = new.workspace_id
  ) then
    raise exception 'brand_content_classification_tenant_mismatch';
  end if;
  return new;
end;
$$;

create trigger brand_content_classifications_tenant_guard
before insert or update on public.brand_content_classifications
for each row execute function public.brand_content_classification_tenant_check();

alter table public.brand_content_classifications enable row level security;

create policy brand_content_classifications_select_member
on public.brand_content_classifications for select
using (public.is_workspace_member(workspace_id));

create policy brand_content_classifications_write_editor
on public.brand_content_classifications for all
using (public.has_workspace_role(
  workspace_id, array['OWNER','ADMIN','EDITOR']::public.workspace_role[]
)) with check (public.has_workspace_role(
  workspace_id, array['OWNER','ADMIN','EDITOR']::public.workspace_role[]
));

comment on table public.brand_content_classifications is
  'Reviewable adaptive-content business classification. Confirmed records are never replaced by automatic website scans.';
