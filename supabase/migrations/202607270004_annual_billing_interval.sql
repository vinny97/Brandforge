alter table public.billing_subscriptions
  add column if not exists billing_interval text not null default 'MONTHLY'
  check (billing_interval in ('MONTHLY', 'ANNUAL'));

comment on column public.billing_subscriptions.billing_interval is
  'Subscription cadence used to determine the credit allowance and renewal period.';
