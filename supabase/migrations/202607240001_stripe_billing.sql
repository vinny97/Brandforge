create table if not exists public.billing_subscriptions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null unique references public.workspaces(id) on delete cascade,
  stripe_customer_id text not null unique check (stripe_customer_id ~ '^cus_'),
  stripe_subscription_id text unique check (
    stripe_subscription_id is null or stripe_subscription_id ~ '^sub_'
  ),
  stripe_price_id text check (
    stripe_price_id is null or stripe_price_id ~ '^price_'
  ),
  status text not null default 'not_started' check (
    status in (
      'not_started',
      'incomplete',
      'incomplete_expired',
      'trialing',
      'active',
      'past_due',
      'canceled',
      'unpaid',
      'paused'
    )
  ),
  trial_started_at timestamptz,
  trial_ends_at timestamptz,
  current_period_started_at timestamptz,
  current_period_ends_at timestamptz,
  cancel_at_period_end boolean not null default false,
  canceled_at timestamptz,
  last_stripe_event_created bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists billing_subscriptions_customer_idx
  on public.billing_subscriptions(stripe_customer_id);
create index if not exists billing_subscriptions_subscription_idx
  on public.billing_subscriptions(stripe_subscription_id)
  where stripe_subscription_id is not null;
create index if not exists billing_subscriptions_status_idx
  on public.billing_subscriptions(status, current_period_ends_at);

alter table public.billing_subscriptions enable row level security;

create policy billing_subscriptions_select_member
on public.billing_subscriptions
for select
using (public.is_workspace_member(workspace_id));

create trigger billing_subscriptions_set_updated_at
before update on public.billing_subscriptions
for each row execute function public.set_updated_at();

create or replace function public.sync_billing_subscription(
  p_workspace_id uuid,
  p_stripe_customer_id text,
  p_stripe_subscription_id text,
  p_stripe_price_id text,
  p_status text,
  p_trial_started_at timestamptz,
  p_trial_ends_at timestamptz,
  p_current_period_started_at timestamptz,
  p_current_period_ends_at timestamptz,
  p_cancel_at_period_end boolean,
  p_canceled_at timestamptz,
  p_event_created bigint
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.billing_subscriptions (
    workspace_id,
    stripe_customer_id,
    stripe_subscription_id,
    stripe_price_id,
    status,
    trial_started_at,
    trial_ends_at,
    current_period_started_at,
    current_period_ends_at,
    cancel_at_period_end,
    canceled_at,
    last_stripe_event_created
  ) values (
    p_workspace_id,
    p_stripe_customer_id,
    p_stripe_subscription_id,
    p_stripe_price_id,
    p_status,
    p_trial_started_at,
    p_trial_ends_at,
    p_current_period_started_at,
    p_current_period_ends_at,
    p_cancel_at_period_end,
    p_canceled_at,
    p_event_created
  )
  on conflict (workspace_id) do update set
    stripe_customer_id = excluded.stripe_customer_id,
    stripe_subscription_id = excluded.stripe_subscription_id,
    stripe_price_id = excluded.stripe_price_id,
    status = excluded.status,
    trial_started_at = excluded.trial_started_at,
    trial_ends_at = excluded.trial_ends_at,
    current_period_started_at = excluded.current_period_started_at,
    current_period_ends_at = excluded.current_period_ends_at,
    cancel_at_period_end = excluded.cancel_at_period_end,
    canceled_at = excluded.canceled_at,
    last_stripe_event_created = excluded.last_stripe_event_created
  where public.billing_subscriptions.last_stripe_event_created
    <= excluded.last_stripe_event_created;
end;
$$;

revoke all on function public.sync_billing_subscription(
  uuid,
  text,
  text,
  text,
  text,
  timestamptz,
  timestamptz,
  timestamptz,
  timestamptz,
  boolean,
  timestamptz,
  bigint
) from public, anon, authenticated;

grant execute on function public.sync_billing_subscription(
  uuid,
  text,
  text,
  text,
  text,
  timestamptz,
  timestamptz,
  timestamptz,
  timestamptz,
  boolean,
  timestamptz,
  bigint
) to service_role;
