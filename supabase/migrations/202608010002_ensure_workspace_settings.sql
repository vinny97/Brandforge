-- Every workspace must have one settings row. Generation and scheduling read
-- this record as required workspace configuration, so create it atomically
-- with the workspace and repair workspaces created before this trigger.
create or replace function public.ensure_workspace_settings()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.workspace_settings (workspace_id)
  values (new.id)
  on conflict (workspace_id) do nothing;
  return new;
end;
$$;

drop trigger if exists workspace_ensure_settings on public.workspaces;
create trigger workspace_ensure_settings
after insert on public.workspaces
for each row execute function public.ensure_workspace_settings();

insert into public.workspace_settings (workspace_id)
select id from public.workspaces
on conflict (workspace_id) do nothing;

-- Recover work abandoned by a stopped or redeployed worker. The previous
-- claim function only considered QUEUED rows, so an expired PROCESSING lock
-- could leave a customer watching an endless spinner forever.
create or replace function public.claim_generation_job(
  worker text,
  lock_minutes integer default 10
) returns public.generation_jobs
language plpgsql security definer set search_path = public as $$
declare claimed public.generation_jobs;
begin
  select * into claimed
  from public.generation_jobs
  where (
    status = 'QUEUED'
    and next_attempt_at <= now()
    and (lock_expires_at is null or lock_expires_at < now())
  ) or (
    status = 'PROCESSING'
    and lock_expires_at < now()
  )
  order by priority asc, created_at asc
  for update skip locked
  limit 1;

  if claimed.id is null then return null; end if;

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

revoke all on function public.claim_generation_job(text, integer)
  from public, anon, authenticated;
grant execute on function public.claim_generation_job(text, integer)
  to service_role;
