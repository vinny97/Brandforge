-- Additive Campaign budget fields. Estimates are advisory; the credit ledger remains authoritative.

alter table public.campaigns
  add column if not exists monthly_credit_cap integer check (monthly_credit_cap is null or monthly_credit_cap >= 0),
  add column if not exists credit_estimate jsonb not null default '{}'::jsonb
    check (jsonb_typeof(credit_estimate) = 'object');

create index if not exists campaigns_workspace_active_budget_idx
  on public.campaigns(workspace_id, status)
  where status in ('ACTIVE', 'PAUSED', 'REVIEW');
