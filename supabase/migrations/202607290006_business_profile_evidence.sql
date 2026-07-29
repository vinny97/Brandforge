alter type public.generation_job_type add value if not exists 'BUSINESS_PROFILE_SYNTHESIS';

create table public.business_fact_evidence (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  field_type text not null,
  value_json jsonb not null,
  source_type text not null check (source_type in ('CUSTOMER_CONFIRMED', 'CONNECTED_OFFICIAL_API', 'WEBSITE', 'CONFIRMED_PUBLIC_SOCIAL', 'GOOGLE_BUSINESS_PROFILE', 'SEARCH_RESULT', 'AI_INFERENCE')),
  source_url text,
  source_page_title text,
  supporting_text text,
  confidence text not null check (confidence in ('HIGH', 'MEDIUM', 'LOW')),
  confirmation_status text not null default 'PROPOSED' check (confirmation_status in ('PROPOSED', 'CONFIRMED', 'REJECTED', 'SUPERSEDED')),
  observed_at timestamptz not null default now(),
  confirmed_at timestamptz,
  confirmed_by_user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index business_fact_evidence_brand_field_idx
  on public.business_fact_evidence(brand_id, field_type, confirmation_status, created_at desc);

create table public.business_fact_conflicts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  field_type text not null,
  current_value jsonb not null,
  proposed_value jsonb not null,
  current_source_type text not null,
  proposed_source_type text not null,
  status text not null default 'OPEN' check (status in ('OPEN', 'RESOLVED', 'DISMISSED')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by_user_id uuid references auth.users(id) on delete set null
);
create index business_fact_conflicts_brand_open_idx
  on public.business_fact_conflicts(brand_id, status, created_at desc);

alter table public.business_fact_evidence enable row level security;
alter table public.business_fact_conflicts enable row level security;
do $$ declare table_name text; begin
  foreach table_name in array array['business_fact_evidence','business_fact_conflicts'] loop
    execute format('create policy %I_select_member on public.%I for select using (public.is_workspace_member(workspace_id))', table_name, table_name);
    execute format('create policy %I_write_editor on public.%I for all using (public.has_workspace_role(workspace_id, array[''OWNER'',''ADMIN'',''EDITOR'']::public.workspace_role[])) with check (public.has_workspace_role(workspace_id, array[''OWNER'',''ADMIN'',''EDITOR'']::public.workspace_role[]))', table_name, table_name);
  end loop;
end $$;
