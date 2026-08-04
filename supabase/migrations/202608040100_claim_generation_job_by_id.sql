-- Allow Trigger.dev (or any worker) to claim a specific generation job by id.
create or replace function public.claim_generation_job_by_id(
  job_id uuid,
  worker text,
  lock_minutes integer default 10
) returns public.generation_jobs
language plpgsql security definer set search_path = public as $$
declare claimed public.generation_jobs;
begin
  select * into claimed
  from public.generation_jobs
  where id = job_id
    and (
      (
        status = 'QUEUED'
        and next_attempt_at <= now()
        and (lock_expires_at is null or lock_expires_at < now())
      ) or (
        status = 'PROCESSING'
        and lock_expires_at < now()
      )
    )
  for update skip locked;

  if claimed.id is null then
    return null;
  end if;

  update public.generation_jobs
  set status = 'PROCESSING',
      locked_at = now(),
      lock_expires_at = now() + make_interval(mins => greatest(1, lock_minutes)),
      locked_by = worker,
      heartbeat_at = now(),
      started_at = coalesce(started_at, now()),
      attempt_count = attempt_count + 1,
      updated_at = now()
  where id = claimed.id
  returning * into claimed;

  return claimed;
end $$;

revoke all on function public.claim_generation_job_by_id(uuid, text, integer)
  from public, anon, authenticated;
grant execute on function public.claim_generation_job_by_id(uuid, text, integer)
  to service_role;
