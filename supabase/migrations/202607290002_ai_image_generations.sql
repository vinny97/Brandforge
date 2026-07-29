-- Durable, internal-only AI image generations. This extends the existing
-- generation_jobs queue and private brandforge-assets bucket.
alter type public.generation_job_type
  add value if not exists 'RIVERFLOW_IMAGE_GENERATION';

create type public.ai_image_generation_status as enum (
  'QUEUED',
  'VALIDATING',
  'SUBMITTING',
  'GENERATING',
  'DECODING',
  'STORING',
  'COMPLETED',
  'FAILED',
  'CANCELLED'
);

create table public.ai_image_generations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete restrict,
  brand_id uuid not null references public.brands(id) on delete restrict,
  internal_test_workspace_id uuid not null references public.internal_test_workspaces(id) on delete restrict,
  internal_test_session_id uuid references public.internal_test_sessions(id) on delete set null,
  internal_test_attempt_id uuid references public.internal_test_attempts(id) on delete set null,
  generation_job_id uuid not null unique references public.generation_jobs(id) on delete restrict,
  provider text not null default 'openrouter' check (provider = 'openrouter'),
  model text not null check (model in (
    'sourceful/riverflow-v2-fast',
    'sourceful/riverflow-v2-pro',
    'sourceful/riverflow-v2.5-fast',
    'sourceful/riverflow-v2.5-pro'
  )),
  model_alias text check (model_alias is null or model_alias in (
    'STANDARD', 'PREMIUM', 'FALLBACK', 'BENCHMARK'
  )),
  prompt_version text not null check (char_length(prompt_version) between 1 and 120),
  prompt_hash text not null check (prompt_hash ~ '^[0-9a-f]{64}$'),
  request_type text not null check (request_type in ('TEXT_TO_IMAGE', 'IMAGE_TO_IMAGE')),
  status public.ai_image_generation_status not null default 'QUEUED',
  candidate_index smallint not null default 0 check (candidate_index >= 0),
  idempotency_key text not null unique check (char_length(idempotency_key) between 20 and 180),
  reference_asset_ids uuid[] not null default '{}',
  reference_roles text[] not null default '{}',
  reference_orders smallint[] not null default '{}',
  sanitized_request_metadata jsonb not null default '{}'::jsonb
    check (jsonb_typeof(sanitized_request_metadata) = 'object' and pg_column_size(sanitized_request_metadata) <= 16384),
  requested_resolution text,
  requested_size text,
  requested_aspect_ratio text,
  requested_output_format text check (
    requested_output_format is null or requested_output_format in ('png', 'jpeg', 'webp')
  ),
  provider_options jsonb not null default '{}'::jsonb
    check (jsonb_typeof(provider_options) = 'object' and pg_column_size(provider_options) <= 8192),
  provider_request_id text,
  estimated_provider_cost numeric(16,8) check (estimated_provider_cost is null or estimated_provider_cost >= 0),
  actual_provider_cost numeric(16,8) check (actual_provider_cost is null or actual_provider_cost >= 0),
  cost_currency text check (cost_currency is null or cost_currency = 'USD'),
  cost_is_final boolean not null default false,
  cost_output_count smallint check (cost_output_count is null or cost_output_count > 0),
  cost_resolution text,
  cost_recorded_at timestamptz,
  output_asset_id uuid references public.assets(id) on delete restrict,
  output_checksum text check (output_checksum is null or output_checksum ~ '^[0-9a-f]{64}$'),
  output_width integer check (output_width is null or output_width > 0),
  output_height integer check (output_height is null or output_height > 0),
  output_mime_type text check (
    output_mime_type is null or output_mime_type in ('image/png', 'image/jpeg', 'image/webp')
  ),
  warning_codes text[] not null default '{}',
  failure_code text,
  safe_failure_message text check (
    safe_failure_message is null or char_length(safe_failure_message) <= 500
  ),
  retry_count integer not null default 0 check (retry_count >= 0),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  completed_at timestamptz,
  failed_at timestamptz,
  cancellation_requested_at timestamptz,
  cancelled_at timestamptz,
  updated_at timestamptz not null default now(),
  check (
    cardinality(reference_asset_ids) = cardinality(reference_roles)
    and cardinality(reference_asset_ids) = cardinality(reference_orders)
  ),
  check (
    reference_roles <@ array[
      'AUTHENTIC_PRODUCT', 'LOGO', 'SCREENSHOT', 'LIFESTYLE_IMAGE',
      'BRAND_REFERENCE', 'SUPPORTING_IMAGE'
    ]::text[]
  )
);

-- Full prompts are deliberately isolated from normal generation metadata and
-- have no authenticated-client policy. Only the service-role worker can read.
create table public.ai_image_generation_prompts (
  generation_id uuid primary key references public.ai_image_generations(id) on delete restrict,
  prompt_text text not null check (char_length(prompt_text) between 1 and 12000),
  prompt_hash text not null check (prompt_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now()
);

create unique index ai_image_generations_idempotency_idx
  on public.ai_image_generations(idempotency_key);
create index ai_image_generations_workspace_status_idx
  on public.ai_image_generations(workspace_id, status, created_at desc);
create index ai_image_generations_job_idx
  on public.ai_image_generations(generation_job_id);
create index ai_image_generations_internal_session_idx
  on public.ai_image_generations(internal_test_session_id, created_at desc)
  where internal_test_session_id is not null;
create index ai_image_generations_created_idx
  on public.ai_image_generations(created_at desc);
create index ai_image_generations_provider_request_idx
  on public.ai_image_generations(provider_request_id)
  where provider_request_id is not null;

create or replace function public.ai_image_generation_tenant_check()
returns trigger language plpgsql set search_path = public as $$
begin
  if not exists (
    select 1 from public.brands b
    where b.id = new.brand_id and b.workspace_id = new.workspace_id
  ) then
    raise exception 'ai_image_generation_brand_tenant_mismatch';
  end if;
  if not exists (
    select 1 from public.internal_test_workspaces itw
    where itw.id = new.internal_test_workspace_id
      and itw.workspace_id = new.workspace_id
      and itw.brand_id = new.brand_id
      and itw.status = 'ACTIVE'
      and itw.billing_mode = 'INTERNAL_TEST'
      and itw.publishing_disabled = true
  ) then
    raise exception 'ai_image_generation_internal_workspace_mismatch';
  end if;
  if new.internal_test_session_id is not null and not exists (
    select 1 from public.internal_test_sessions its
    where its.id = new.internal_test_session_id
      and its.internal_test_workspace_id = new.internal_test_workspace_id
      and its.workspace_id = new.workspace_id
      and its.brand_id = new.brand_id
  ) then
    raise exception 'ai_image_generation_session_tenant_mismatch';
  end if;
  if new.internal_test_attempt_id is not null and not exists (
    select 1
    from public.internal_test_attempts ita
    join public.internal_test_sessions its on its.id = ita.internal_test_session_id
    where ita.id = new.internal_test_attempt_id
      and its.internal_test_workspace_id = new.internal_test_workspace_id
      and its.workspace_id = new.workspace_id
      and its.brand_id = new.brand_id
  ) then
    raise exception 'ai_image_generation_attempt_tenant_mismatch';
  end if;
  return new;
end $$;

create trigger ai_image_generations_tenant_check
before insert or update of workspace_id, brand_id, internal_test_workspace_id,
  internal_test_session_id, internal_test_attempt_id
on public.ai_image_generations
for each row execute function public.ai_image_generation_tenant_check();

create or replace function public.ai_image_generation_state_check()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.status = old.status then return new; end if;
  if (old.status = 'QUEUED' and new.status in ('VALIDATING','CANCELLED','FAILED'))
    or (old.status = 'VALIDATING' and new.status in ('SUBMITTING','CANCELLED','FAILED'))
    or (old.status = 'SUBMITTING' and new.status in ('GENERATING','FAILED','CANCELLED'))
    or (old.status = 'GENERATING' and new.status in ('DECODING','FAILED','CANCELLED'))
    or (old.status = 'DECODING' and new.status in ('STORING','FAILED','CANCELLED'))
    or (old.status = 'STORING' and new.status in ('COMPLETED','FAILED','CANCELLED'))
    or (old.status = 'FAILED' and new.status = 'QUEUED')
  then return new;
  end if;
  raise exception 'invalid_ai_image_generation_transition:%->%', old.status, new.status;
end $$;

create trigger ai_image_generations_state_check
before update of status on public.ai_image_generations
for each row execute function public.ai_image_generation_state_check();

create trigger ai_image_generations_set_updated_at
before update on public.ai_image_generations
for each row execute function public.set_updated_at();

-- Transactional enqueue prevents a generation row and its queue job from
-- diverging during duplicate submissions or process failure.
create or replace function public.enqueue_ai_image_generation(
  p_generation_id uuid,
  p_job_id uuid,
  p_workspace_id uuid,
  p_brand_id uuid,
  p_internal_test_workspace_id uuid,
  p_internal_test_session_id uuid,
  p_internal_test_attempt_id uuid,
  p_provider text,
  p_model text,
  p_model_alias text,
  p_prompt_version text,
  p_prompt_hash text,
  p_prompt_text text,
  p_request_type text,
  p_candidate_index smallint,
  p_idempotency_key text,
  p_reference_asset_ids uuid[],
  p_reference_roles text[],
  p_reference_orders smallint[],
  p_sanitized_request_metadata jsonb,
  p_requested_resolution text,
  p_requested_size text,
  p_requested_aspect_ratio text,
  p_requested_output_format text,
  p_provider_options jsonb,
  p_estimated_provider_cost numeric,
  p_created_by uuid
) returns public.ai_image_generations
language plpgsql security definer set search_path = public as $$
declare
  existing public.ai_image_generations;
begin
  select * into existing
  from public.ai_image_generations
  where idempotency_key = p_idempotency_key;
  if existing.id is not null then return existing; end if;

  insert into public.generation_jobs (
    id, workspace_id, brand_id, job_type, status, idempotency_key,
    maximum_attempts, input_payload
  ) values (
    p_job_id, p_workspace_id, p_brand_id, 'RIVERFLOW_IMAGE_GENERATION',
    'QUEUED', p_idempotency_key, 3,
    jsonb_build_object('generationId', p_generation_id)
  );

  insert into public.ai_image_generations (
    id, workspace_id, brand_id, internal_test_workspace_id,
    internal_test_session_id, internal_test_attempt_id, generation_job_id,
    provider, model, model_alias, prompt_version, prompt_hash, request_type,
    candidate_index, idempotency_key, reference_asset_ids, reference_roles,
    reference_orders, sanitized_request_metadata, requested_resolution,
    requested_size, requested_aspect_ratio, requested_output_format,
    provider_options, estimated_provider_cost, cost_currency, created_by
  ) values (
    p_generation_id, p_workspace_id, p_brand_id, p_internal_test_workspace_id,
    p_internal_test_session_id, p_internal_test_attempt_id, p_job_id,
    p_provider, p_model, p_model_alias, p_prompt_version, p_prompt_hash,
    p_request_type, p_candidate_index, p_idempotency_key,
    coalesce(p_reference_asset_ids, '{}'), coalesce(p_reference_roles, '{}'),
    coalesce(p_reference_orders, '{}'),
    coalesce(p_sanitized_request_metadata, '{}'::jsonb),
    p_requested_resolution, p_requested_size, p_requested_aspect_ratio,
    p_requested_output_format, coalesce(p_provider_options, '{}'::jsonb),
    p_estimated_provider_cost, case when p_estimated_provider_cost is null then null else 'USD' end,
    p_created_by
  ) returning * into existing;

  insert into public.ai_image_generation_prompts (
    generation_id, prompt_text, prompt_hash
  ) values (p_generation_id, p_prompt_text, p_prompt_hash);

  return existing;
exception
  when unique_violation then
    select * into existing
    from public.ai_image_generations
    where idempotency_key = p_idempotency_key;
    if existing.id is null then raise; end if;
    return existing;
end $$;

-- Atomically create (or recover) the pending asset and complete the generation.
create or replace function public.complete_ai_image_generation(
  p_generation_id uuid,
  p_worker text,
  p_asset_id uuid,
  p_storage_bucket text,
  p_storage_path text,
  p_mime_type text,
  p_width integer,
  p_height integer,
  p_file_size_bytes bigint,
  p_checksum text
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  generation public.ai_image_generations;
  existing_asset public.assets;
begin
  select aig.* into generation
  from public.ai_image_generations aig
  join public.generation_jobs gj on gj.id = aig.generation_job_id
  where aig.id = p_generation_id
    and gj.locked_by = p_worker
    and gj.status = 'PROCESSING'
  for update of aig;
  if generation.id is null then raise exception 'ai_image_generation_lock_lost'; end if;
  if generation.status = 'COMPLETED' then return generation.output_asset_id; end if;
  if generation.status <> 'STORING' then raise exception 'ai_image_generation_not_storing'; end if;

  select * into existing_asset from public.assets where storage_path = p_storage_path;
  if existing_asset.id is not null then
    if existing_asset.workspace_id <> generation.workspace_id
      or existing_asset.brand_id <> generation.brand_id
      or existing_asset.metadata->>'aiImageGenerationId' <> generation.id::text
    then raise exception 'ai_image_generation_storage_path_conflict'; end if;
  else
    insert into public.assets (
      id, workspace_id, brand_id, type, source, storage_bucket, storage_path,
      mime_type, width, height, file_size_bytes, approval_status,
      eligibility_status, is_preferred, do_not_use, metadata
    ) values (
      p_asset_id, generation.workspace_id, generation.brand_id,
      'GENERATED_IMAGE', 'AI_GENERATED', p_storage_bucket, p_storage_path,
      p_mime_type, p_width, p_height, p_file_size_bytes, 'PENDING',
      'NEEDS_REVIEW', false, false,
      jsonb_build_object(
        'aiImageGenerationId', generation.id,
        'provider', generation.provider,
        'model', generation.model,
        'checksumSha256', p_checksum,
        'generatedAt', now()
      )
    ) returning * into existing_asset;
  end if;

  update public.ai_image_generations
  set status = 'COMPLETED', output_asset_id = existing_asset.id,
      output_checksum = p_checksum, output_width = p_width,
      output_height = p_height, output_mime_type = p_mime_type,
      completed_at = now(), failed_at = null, failure_code = null,
      safe_failure_message = null
  where id = generation.id;

  update public.internal_test_attempts
  set output_asset_id = existing_asset.id, asset_id = existing_asset.id,
      generation_job_id = generation.generation_job_id
  where id = generation.internal_test_attempt_id;

  return existing_asset.id;
end $$;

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
  set status = case when will_retry then 'QUEUED' else 'FAILED' end,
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

create or replace function public.cancel_ai_image_generation(
  p_generation_id uuid,
  p_user_id uuid
) returns boolean
language plpgsql security definer set search_path = public as $$
declare generation public.ai_image_generations;
begin
  select * into generation from public.ai_image_generations
  where id = p_generation_id for update;
  if generation.id is null then return false; end if;
  if not exists (
    select 1 from public.internal_test_admins ita
    join public.internal_test_workspace_members itwm
      on itwm.user_id = ita.user_id
     and itwm.internal_test_workspace_id = generation.internal_test_workspace_id
    where ita.user_id = p_user_id and itwm.role = 'MANAGER'
  ) then raise exception 'ai_image_generation_cancel_denied'; end if;
  if generation.status in ('COMPLETED','FAILED','CANCELLED') then return false; end if;

  if generation.status in ('QUEUED','VALIDATING') then
    update public.ai_image_generations
    set status = 'CANCELLED', cancellation_requested_at = now(),
        cancelled_at = now()
    where id = generation.id;
    update public.generation_jobs
    set status = 'CANCELLED', completed_at = now(), locked_at = null,
        lock_expires_at = null, locked_by = null, updated_at = now()
    where id = generation.generation_job_id
      and status in ('QUEUED','PROCESSING');
  else
    -- A paid request may already be in flight. Keep the worker lock so it can
    -- persist returned cost, then let the controlled failure path cancel it.
    update public.ai_image_generations
    set cancellation_requested_at = now()
    where id = generation.id;
  end if;
  return true;
end $$;

alter table public.ai_image_generations enable row level security;
alter table public.ai_image_generation_prompts enable row level security;
-- No authenticated-client policies: F3 is internal server/worker only.

revoke all on table public.ai_image_generations from anon, authenticated;
revoke all on table public.ai_image_generation_prompts from anon, authenticated;
revoke all on function public.enqueue_ai_image_generation(
  uuid, uuid, uuid, uuid, uuid, uuid, uuid, text, text, text, text, text,
  text, text, smallint, text, uuid[], text[], smallint[], jsonb, text, text,
  text, text, jsonb, numeric, uuid
) from public, anon, authenticated;
revoke all on function public.complete_ai_image_generation(
  uuid, text, uuid, text, text, text, integer, integer, bigint, text
) from public, anon, authenticated;
revoke all on function public.fail_riverflow_generation_job(
  uuid, uuid, text, text, text, boolean
) from public, anon, authenticated;
revoke all on function public.cancel_ai_image_generation(uuid, uuid)
  from public, anon, authenticated;

grant execute on function public.enqueue_ai_image_generation(
  uuid, uuid, uuid, uuid, uuid, uuid, uuid, text, text, text, text, text,
  text, text, smallint, text, uuid[], text[], smallint[], jsonb, text, text,
  text, text, jsonb, numeric, uuid
) to service_role;
grant execute on function public.complete_ai_image_generation(
  uuid, text, uuid, text, text, text, integer, integer, bigint, text
) to service_role;
grant execute on function public.fail_riverflow_generation_job(
  uuid, uuid, text, text, text, boolean
) to service_role;
grant execute on function public.cancel_ai_image_generation(uuid, uuid)
  to service_role;
