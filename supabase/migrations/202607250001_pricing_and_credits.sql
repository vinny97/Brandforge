alter table public.billing_subscriptions
  alter column stripe_customer_id drop not null;

alter table public.billing_subscriptions
  add column if not exists plan text not null default 'FREE'
  check (plan in ('FREE', 'STARTER', 'GROWTH'));

create table if not exists public.workspace_credit_balances (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null unique references public.workspaces(id) on delete cascade,
  monthly_credits_remaining integer not null default 0 check (monthly_credits_remaining >= 0),
  purchased_credits_remaining integer not null default 0 check (purchased_credits_remaining >= 0),
  monthly_credits_allowance integer not null default 10 check (monthly_credits_allowance >= 0),
  billing_period_start timestamptz not null,
  billing_period_end timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.credit_transactions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  content_item_id uuid,
  transaction_type text not null check (transaction_type in (
    'MONTHLY_ALLOWANCE', 'MONTHLY_RESET', 'TOP_UP_PURCHASE',
    'GENERATION_USAGE', 'GENERATION_REVERSAL', 'ADMIN_ADJUSTMENT',
    'REFUND', 'REVERSAL'
  )),
  credit_bucket text not null check (credit_bucket in ('MONTHLY', 'PURCHASED', 'BOTH')),
  amount integer not null,
  monthly_balance_after integer not null check (monthly_balance_after >= 0),
  purchased_balance_after integer not null check (purchased_balance_after >= 0),
  action text,
  description text,
  idempotency_key text not null unique,
  stripe_checkout_session_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists credit_transactions_workspace_created_idx
  on public.credit_transactions(workspace_id, created_at desc);

create table if not exists public.credit_reservations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  content_item_id uuid,
  action text not null,
  requested_amount integer not null check (requested_amount > 0),
  monthly_amount integer not null default 0 check (monthly_amount >= 0),
  purchased_amount integer not null default 0 check (purchased_amount >= 0),
  status text not null default 'RESERVED'
    check (status in ('RESERVED', 'FINALIZED', 'REVERSED')),
  idempotency_key text not null unique,
  metadata jsonb not null default '{}'::jsonb,
  finalized_at timestamptz,
  reversed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.stripe_webhook_events (
  id uuid primary key default gen_random_uuid(),
  stripe_event_id text not null unique,
  event_type text not null,
  processed boolean not null default false,
  processing_error text,
  payload jsonb not null,
  created_at timestamptz not null default now(),
  processed_at timestamptz
);

alter table public.workspace_credit_balances enable row level security;
alter table public.credit_transactions enable row level security;
alter table public.credit_reservations enable row level security;
alter table public.stripe_webhook_events enable row level security;

create policy workspace_credit_balances_select_member
on public.workspace_credit_balances for select
using (public.is_workspace_member(workspace_id));

create policy credit_transactions_select_member
on public.credit_transactions for select
using (public.is_workspace_member(workspace_id));

create policy credit_reservations_select_member
on public.credit_reservations for select
using (public.is_workspace_member(workspace_id));

create trigger workspace_credit_balances_set_updated_at
before update on public.workspace_credit_balances
for each row execute function public.set_updated_at();

create or replace function public.initialize_workspace_billing(p_workspace_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  period_start timestamptz := now();
  period_end timestamptz := now() + interval '1 month';
begin
  insert into public.billing_subscriptions (workspace_id, status, plan)
  values (p_workspace_id, 'not_started', 'FREE')
  on conflict (workspace_id) do nothing;

  insert into public.workspace_credit_balances (
    workspace_id, monthly_credits_remaining, purchased_credits_remaining,
    monthly_credits_allowance, billing_period_start, billing_period_end
  ) values (p_workspace_id, 10, 0, 10, period_start, period_end)
  on conflict (workspace_id) do nothing;

  insert into public.credit_transactions (
    workspace_id, transaction_type, credit_bucket, amount,
    monthly_balance_after, purchased_balance_after, action, description,
    idempotency_key
  ) values (
    p_workspace_id, 'MONTHLY_ALLOWANCE', 'MONTHLY', 10, 10, 0,
    'FREE_ALLOWANCE', 'Initial Free monthly allowance',
    'initial-free-allowance:' || p_workspace_id::text
  ) on conflict (idempotency_key) do nothing;
end $$;

create or replace function public.reserve_workspace_credits(
  p_workspace_id uuid,
  p_user_id uuid,
  p_action text,
  p_amount integer,
  p_content_item_id uuid,
  p_idempotency_key text,
  p_metadata jsonb default '{}'::jsonb
) returns public.credit_reservations
language plpgsql security definer set search_path = public as $$
declare
  balance public.workspace_credit_balances%rowtype;
  reservation public.credit_reservations%rowtype;
  from_monthly integer;
  from_purchased integer;
begin
  select * into reservation from public.credit_reservations
  where idempotency_key = p_idempotency_key;
  if found then return reservation; end if;
  if p_amount <= 0 then raise exception 'invalid_credit_amount'; end if;

  perform public.initialize_workspace_billing(p_workspace_id);
  select * into balance from public.workspace_credit_balances
  where workspace_id = p_workspace_id for update;

  if balance.monthly_credits_remaining + balance.purchased_credits_remaining < p_amount then
    raise exception 'insufficient_credits';
  end if;

  from_monthly := least(balance.monthly_credits_remaining, p_amount);
  from_purchased := p_amount - from_monthly;

  update public.workspace_credit_balances set
    monthly_credits_remaining = monthly_credits_remaining - from_monthly,
    purchased_credits_remaining = purchased_credits_remaining - from_purchased
  where workspace_id = p_workspace_id
  returning * into balance;

  insert into public.credit_reservations (
    workspace_id, user_id, content_item_id, action, requested_amount,
    monthly_amount, purchased_amount, idempotency_key, metadata
  ) values (
    p_workspace_id, p_user_id, p_content_item_id, p_action, p_amount,
    from_monthly, from_purchased, p_idempotency_key, p_metadata
  ) returning * into reservation;

  if from_monthly > 0 then
    insert into public.credit_transactions (
      workspace_id, user_id, content_item_id, transaction_type, credit_bucket,
      amount, monthly_balance_after, purchased_balance_after, action,
      description, idempotency_key, metadata
    ) values (
      p_workspace_id, p_user_id, p_content_item_id, 'GENERATION_USAGE', 'MONTHLY',
      -from_monthly, balance.monthly_credits_remaining,
      balance.purchased_credits_remaining, p_action, 'Generation credit reservation',
      p_idempotency_key || ':monthly', p_metadata
    );
  end if;
  if from_purchased > 0 then
    insert into public.credit_transactions (
      workspace_id, user_id, content_item_id, transaction_type, credit_bucket,
      amount, monthly_balance_after, purchased_balance_after, action,
      description, idempotency_key, metadata
    ) values (
      p_workspace_id, p_user_id, p_content_item_id, 'GENERATION_USAGE', 'PURCHASED',
      -from_purchased, balance.monthly_credits_remaining,
      balance.purchased_credits_remaining, p_action, 'Generation credit reservation',
      p_idempotency_key || ':purchased', p_metadata
    );
  end if;
  return reservation;
end $$;

create or replace function public.finalize_credit_reservation(p_idempotency_key text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  update public.credit_reservations
  set status = 'FINALIZED', finalized_at = coalesce(finalized_at, now())
  where idempotency_key = p_idempotency_key and status = 'RESERVED';
  return found or exists (
    select 1 from public.credit_reservations
    where idempotency_key = p_idempotency_key and status = 'FINALIZED'
  );
end $$;

create or replace function public.reverse_credit_reservation(
  p_idempotency_key text,
  p_reason text
) returns boolean language plpgsql security definer set search_path = public as $$
declare
  reservation public.credit_reservations%rowtype;
  balance public.workspace_credit_balances%rowtype;
begin
  select * into reservation from public.credit_reservations
  where idempotency_key = p_idempotency_key for update;
  if not found then return false; end if;
  if reservation.status = 'REVERSED' then return true; end if;
  if reservation.status <> 'RESERVED' then return false; end if;

  select * into balance from public.workspace_credit_balances
  where workspace_id = reservation.workspace_id for update;
  update public.workspace_credit_balances set
    monthly_credits_remaining = monthly_credits_remaining + reservation.monthly_amount,
    purchased_credits_remaining = purchased_credits_remaining + reservation.purchased_amount
  where workspace_id = reservation.workspace_id
  returning * into balance;

  update public.credit_reservations
  set status = 'REVERSED', reversed_at = now()
  where id = reservation.id;

  insert into public.credit_transactions (
    workspace_id, user_id, content_item_id, transaction_type, credit_bucket,
    amount, monthly_balance_after, purchased_balance_after, action,
    description, idempotency_key, metadata
  ) values (
    reservation.workspace_id, reservation.user_id, reservation.content_item_id,
    'GENERATION_REVERSAL',
    case when reservation.monthly_amount > 0 and reservation.purchased_amount > 0
      then 'BOTH'
      when reservation.monthly_amount > 0 then 'MONTHLY'
      else 'PURCHASED' end,
    reservation.requested_amount, balance.monthly_credits_remaining,
    balance.purchased_credits_remaining, reservation.action, p_reason,
    p_idempotency_key || ':reversal', reservation.metadata
  ) on conflict (idempotency_key) do nothing;
  return true;
end $$;

create or replace function public.grant_purchased_credits(
  p_workspace_id uuid,
  p_amount integer,
  p_idempotency_key text,
  p_checkout_session_id text,
  p_metadata jsonb default '{}'::jsonb
) returns void language plpgsql security definer set search_path = public as $$
declare balance public.workspace_credit_balances%rowtype;
begin
  if p_amount <= 0 then raise exception 'invalid_credit_amount'; end if;
  if exists (select 1 from public.credit_transactions where idempotency_key = p_idempotency_key)
    then return; end if;
  perform public.initialize_workspace_billing(p_workspace_id);
  select * into balance from public.workspace_credit_balances
  where workspace_id = p_workspace_id for update;
  update public.workspace_credit_balances
  set purchased_credits_remaining = purchased_credits_remaining + p_amount
  where workspace_id = p_workspace_id returning * into balance;
  insert into public.credit_transactions (
    workspace_id, transaction_type, credit_bucket, amount,
    monthly_balance_after, purchased_balance_after, action, description,
    idempotency_key, stripe_checkout_session_id, metadata
  ) values (
    p_workspace_id, 'TOP_UP_PURCHASE', 'PURCHASED', p_amount,
    balance.monthly_credits_remaining, balance.purchased_credits_remaining,
    'CREDIT_TOP_UP', 'Purchased credit pack', p_idempotency_key,
    p_checkout_session_id, p_metadata
  );
end $$;

create or replace function public.set_workspace_plan_allowance(
  p_workspace_id uuid,
  p_plan text,
  p_allowance integer,
  p_period_start timestamptz,
  p_period_end timestamptz,
  p_idempotency_key text,
  p_reset boolean
) returns void language plpgsql security definer set search_path = public as $$
declare
  balance public.workspace_credit_balances%rowtype;
  consumed integer;
  next_remaining integer;
  delta integer;
begin
  if p_plan not in ('FREE', 'STARTER', 'GROWTH') then raise exception 'invalid_plan'; end if;
  if exists (select 1 from public.credit_transactions where idempotency_key = p_idempotency_key)
    then return; end if;
  perform public.initialize_workspace_billing(p_workspace_id);
  select * into balance from public.workspace_credit_balances
  where workspace_id = p_workspace_id for update;

  consumed := greatest(balance.monthly_credits_allowance - balance.monthly_credits_remaining, 0);
  next_remaining := case when p_reset then p_allowance
    else greatest(balance.monthly_credits_remaining, p_allowance - consumed) end;
  delta := next_remaining - balance.monthly_credits_remaining;

  update public.workspace_credit_balances set
    monthly_credits_remaining = next_remaining,
    monthly_credits_allowance = p_allowance,
    billing_period_start = p_period_start,
    billing_period_end = p_period_end
  where workspace_id = p_workspace_id returning * into balance;
  update public.billing_subscriptions set plan = p_plan
  where workspace_id = p_workspace_id;

  insert into public.credit_transactions (
    workspace_id, transaction_type, credit_bucket, amount,
    monthly_balance_after, purchased_balance_after, action, description,
    idempotency_key, metadata
  ) values (
    p_workspace_id,
    case when p_reset then 'MONTHLY_RESET' else 'MONTHLY_ALLOWANCE' end,
    'MONTHLY', delta, balance.monthly_credits_remaining,
    balance.purchased_credits_remaining, 'PLAN_ALLOWANCE',
    case when p_reset then 'Monthly allowance reset' else 'Plan allowance updated' end,
    p_idempotency_key, jsonb_build_object('plan', p_plan, 'allowance', p_allowance)
  );
end $$;

revoke all on function public.initialize_workspace_billing(uuid) from public, anon, authenticated;
revoke all on function public.reserve_workspace_credits(uuid, uuid, text, integer, uuid, text, jsonb) from public, anon, authenticated;
revoke all on function public.finalize_credit_reservation(text) from public, anon, authenticated;
revoke all on function public.reverse_credit_reservation(text, text) from public, anon, authenticated;
revoke all on function public.grant_purchased_credits(uuid, integer, text, text, jsonb) from public, anon, authenticated;
revoke all on function public.set_workspace_plan_allowance(uuid, text, integer, timestamptz, timestamptz, text, boolean) from public, anon, authenticated;

grant execute on function public.initialize_workspace_billing(uuid) to service_role;
grant execute on function public.reserve_workspace_credits(uuid, uuid, text, integer, uuid, text, jsonb) to service_role;
grant execute on function public.finalize_credit_reservation(text) to service_role;
grant execute on function public.reverse_credit_reservation(text, text) to service_role;
grant execute on function public.grant_purchased_credits(uuid, integer, text, text, jsonb) to service_role;
grant execute on function public.set_workspace_plan_allowance(uuid, text, integer, timestamptz, timestamptz, text, boolean) to service_role;

do $$
declare workspace_record record;
begin
  for workspace_record in select id from public.workspaces loop
    perform public.initialize_workspace_billing(workspace_record.id);
  end loop;
end $$;
