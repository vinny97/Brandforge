-- A failed result must never consume customer credits. Permit an explicit,
-- idempotent refund even if an application bug previously finalized the
-- reservation, then perform terminal job refunds inside the same database
-- call that marks the job failed.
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
  if reservation.status not in ('RESERVED', 'FINALIZED') then return false; end if;

  select * into balance from public.workspace_credit_balances
  where workspace_id = reservation.workspace_id for update;
  update public.workspace_credit_balances set
    monthly_credits_remaining = monthly_credits_remaining + reservation.monthly_amount,
    purchased_credits_remaining = purchased_credits_remaining + reservation.purchased_amount
  where workspace_id = reservation.workspace_id
  returning * into balance;

  update public.credit_reservations
  set status = 'REVERSED', reversed_at = coalesce(reversed_at, now())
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

create or replace function public.fail_generation_job(
  job_id uuid,
  worker text,
  code text,
  user_message text,
  internal_message text
) returns boolean language plpgsql security definer set search_path = public as $$
declare
  attempts integer;
  maximum integer;
  reservation_key text;
begin
  select attempt_count, maximum_attempts, idempotency_key
  into attempts, maximum, reservation_key
  from public.generation_jobs
  where id = job_id and locked_by = worker
  for update;
  if not found then return false; end if;

  update public.generation_jobs
  set status = case when attempts >= maximum then 'FAILED' else 'QUEUED' end,
      error_code = code,
      user_error_message = user_message,
      internal_error_message = internal_message,
      next_attempt_at = case
        when attempts >= maximum then next_attempt_at
        else now() + make_interval(secs => least(3600, power(2, attempts)::integer * 15))
      end,
      completed_at = case when attempts >= maximum then now() else null end,
      locked_at = null,
      lock_expires_at = null,
      locked_by = null,
      updated_at = now()
  where id = job_id;

  if attempts >= maximum then
    perform public.reverse_credit_reservation(
      reservation_key,
      'Generation failed before a result was delivered.'
    );
  end if;
  return true;
end $$;

revoke all on function public.reverse_credit_reservation(text, text)
  from public, anon, authenticated;
revoke all on function public.fail_generation_job(uuid, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.reverse_credit_reservation(text, text)
  to service_role;
grant execute on function public.fail_generation_job(uuid, text, text, text, text)
  to service_role;

