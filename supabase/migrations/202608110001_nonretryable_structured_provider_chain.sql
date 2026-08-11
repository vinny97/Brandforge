-- Once the complete creative-brief provider chain has been attempted, retrying
-- the same job on the minute poller only repeats paid model calls. Mark it
-- terminal and leave an explicit user-initiated retry as the recovery path.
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
  will_retry boolean;
begin
  select attempt_count, maximum_attempts, idempotency_key
  into attempts, maximum, reservation_key
  from public.generation_jobs
  where id = job_id and locked_by = worker
  for update;
  if not found then return false; end if;

  will_retry := attempts < maximum
    and code not in (
      'AI_PROVIDER_CREDITS_EXHAUSTED',
      'AI_PROVIDER_CHAIN_EXHAUSTED'
    );

  update public.generation_jobs
  set status = case when will_retry
        then 'QUEUED'::public.generation_job_status
        else 'FAILED'::public.generation_job_status end,
      error_code = code,
      user_error_message = user_message,
      internal_error_message = internal_message,
      next_attempt_at = case when will_retry
        then now() + make_interval(secs => least(3600, power(2, attempts)::integer * 15))
        else next_attempt_at end,
      completed_at = case when will_retry then null else now() end,
      locked_at = null,
      lock_expires_at = null,
      locked_by = null,
      updated_at = now()
  where id = job_id;

  if not will_retry then
    perform public.reverse_credit_reservation(
      reservation_key,
      'Generation failed before a result was delivered.'
    );
  end if;
  return true;
end $$;

revoke all on function public.fail_generation_job(uuid, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.fail_generation_job(uuid, text, text, text, text)
  to service_role;
