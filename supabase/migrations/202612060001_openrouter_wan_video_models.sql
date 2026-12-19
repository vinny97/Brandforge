alter table public.ai_video_jobs
  drop constraint if exists ai_video_jobs_provider_check;

alter table public.ai_video_jobs
  add constraint ai_video_jobs_provider_check
  check (provider in ('RUNWAY', 'OPENROUTER'));

alter table public.ai_video_jobs
  add column if not exists provider_task_url text;

create index if not exists ai_video_jobs_provider_status_idx
  on public.ai_video_jobs(provider, status, created_at asc);
