-- Repair older production functions that were accepted by Postgres but fail
-- plpgsql_check because enum CASE expressions are inferred as text and output
-- column names collide with table columns.

create or replace function public.fail_riverflow_generation_job(
  p_generation_id uuid,
  p_job_id uuid,
  p_worker text,
  p_code text,
  p_safe_message text,
  p_retryable boolean
) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  attempts integer;
  maximum integer;
  will_retry boolean;
begin
  select attempt_count, maximum_attempts into attempts, maximum
  from public.generation_jobs
  where id = p_job_id and locked_by = p_worker and status = 'PROCESSING'
  for update;
  if not found then return false; end if;
  if p_code = 'RIVERFLOW_GENERATION_CANCELLED' then
    update public.ai_image_generations
    set status = 'CANCELLED', cancelled_at = now(),
        failure_code = null, safe_failure_message = null
    where id = p_generation_id
      and status not in ('COMPLETED','FAILED','CANCELLED');
    update public.generation_jobs
    set status = 'CANCELLED', completed_at = now(),
        locked_at = null, lock_expires_at = null, locked_by = null,
        updated_at = now()
    where id = p_job_id;
    return true;
  end if;
  will_retry := p_retryable and attempts < maximum
    and p_code <> 'OPENROUTER_RESULT_STATE_UNKNOWN'
    and p_code <> 'OUTPUT_STORAGE_FAILED';

  update public.ai_image_generations
  set status = 'FAILED',
      failure_code = p_code,
      safe_failure_message = left(p_safe_message, 500),
      retry_count = greatest(retry_count, attempts),
      failed_at = now()
  where id = p_generation_id and status not in ('COMPLETED','CANCELLED');

  if will_retry then
    update public.ai_image_generations
    set status = 'QUEUED', failed_at = null
    where id = p_generation_id and status = 'FAILED';
  end if;

  update public.generation_jobs
  set status = case when will_retry
        then 'QUEUED'::public.generation_job_status
        else 'FAILED'::public.generation_job_status end,
      error_code = p_code, user_error_message = left(p_safe_message, 500),
      internal_error_message = null,
      next_attempt_at = case when will_retry
        then now() + make_interval(secs => least(3600, power(2, attempts)::integer * 15))
        else next_attempt_at end,
      completed_at = case when will_retry then null else now() end,
      locked_at = null, lock_expires_at = null, locked_by = null,
      updated_at = now()
  where id = p_job_id;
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
  set status = case when attempts >= maximum
        then 'FAILED'::public.generation_job_status
        else 'QUEUED'::public.generation_job_status end,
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

-- Preserve the already-deployed bodies while making variable resolution
-- explicit. This is safer than duplicating four large transactional functions.
do $repair$
declare
  signature text;
  conflict_mode text;
  definition text;
begin
  for signature, conflict_mode in
    select * from (values
      ('public.create_creative_version_with_generated_document(jsonb,jsonb,text,text)', 'use_variable'),
      ('public.autosave_editable_creative_document(uuid,bigint,jsonb,jsonb,uuid,text,text)', 'use_column'),
      ('public.complete_creative_editor_save(uuid,jsonb,jsonb,jsonb,text,text,text,jsonb)', 'use_column'),
      ('public.select_creative_editor_version(uuid,uuid,text,uuid,boolean)', 'use_column')
    ) as repairs(signature, conflict_mode)
  loop
    select pg_get_functiondef(signature::regprocedure) into definition;
    definition := overlay(
      definition placing
        '$function$' || chr(10) || '#variable_conflict ' || conflict_mode
      from position('$function$' in definition)
      for length('$function$')
    );
    execute definition;
  end loop;
end
$repair$;

revoke all on function public.fail_riverflow_generation_job(
  uuid, uuid, text, text, text, boolean
) from public, anon, authenticated;
grant execute on function public.fail_riverflow_generation_job(
  uuid, uuid, text, text, text, boolean
) to service_role;
revoke all on function public.fail_generation_job(uuid, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.fail_generation_job(uuid, text, text, text, text)
  to service_role;
