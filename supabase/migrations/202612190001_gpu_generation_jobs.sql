alter type public.generation_job_type add value if not exists 'GPU_GENERATION';
alter table public.ai_media_generations drop constraint if exists ai_media_generations_provider_check;
alter table public.ai_media_generations add constraint ai_media_generations_provider_check check (provider in ('qwen-cloud','openrouter','runpod','modal','ideogram','google','google-veo'));
alter table public.ai_media_generations drop constraint if exists ai_media_generations_requested_provider_check;
alter table public.ai_media_generations add constraint ai_media_generations_requested_provider_check check (requested_provider is null or requested_provider in ('qwen-cloud','openrouter','runpod','modal','ideogram','google','google-veo'));

create table public.gpu_generation_jobs (
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references public.workspaces(id),
 brand_id uuid not null references public.brands(id),
 user_id uuid,
 provider text not null default 'modal',
 model_key text not null,
 idempotency_key text not null,
 request_hash text not null,
 input jsonb not null,
 status text not null default 'QUEUED' check(status in ('QUEUED','RUNNING','UNKNOWN','STORED','SUCCEEDED','FAILED')),
 bill_customer boolean not null default true,
 credit_reserved boolean not null default false,
 resume_url text,
 sdk_call_id text,
 transport text not null default 'http' check(transport in ('http','sdk')),
 output_asset_id uuid references public.assets(id),
 result jsonb,
 estimated_cost_usd numeric(12,6) not null default 0 check(estimated_cost_usd >= 0),
 error_message text,
 started_at timestamptz,
 completed_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(workspace_id, idempotency_key)
);
create index gpu_generation_jobs_active on public.gpu_generation_jobs(status, updated_at);
alter table public.gpu_generation_jobs enable row level security;
-- All access passes through authenticated workspace-scoped server routes.
revoke all on public.gpu_generation_jobs from anon, authenticated;
grant all on public.gpu_generation_jobs to service_role;

-- One transaction serializes capacity checks and the transition before external I/O.
-- UNKNOWN occupies capacity until resolved: a timed-out GPU may still be running.
create function public.claim_gpu_generation(p_id uuid, p_global_limit integer, p_user_limit integer)
returns boolean language plpgsql security definer set search_path = public as $$
declare j public.gpu_generation_jobs; n integer;
begin
 perform pg_advisory_xact_lock(71920261219);
 select * into j from public.gpu_generation_jobs where id = p_id for update;
 if not found or j.status <> 'QUEUED' then return false; end if;
 select count(*) into n from public.gpu_generation_jobs where status in ('RUNNING','UNKNOWN');
 if n >= greatest(1, p_global_limit) then return false; end if;
 select count(*) into n from public.gpu_generation_jobs where status in ('RUNNING','UNKNOWN')
 and (user_id = j.user_id or (j.user_id is null and workspace_id = j.workspace_id));
 if n >= greatest(1, p_user_limit) then return false; end if;
 update public.gpu_generation_jobs set status='RUNNING', started_at=now(), updated_at=now() where id=p_id;
 return true;
end $$;
revoke all on function public.claim_gpu_generation(uuid,integer,integer) from public, anon, authenticated;
grant execute on function public.claim_gpu_generation(uuid,integer,integer) to service_role;
