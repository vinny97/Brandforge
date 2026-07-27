create table public.tiktok_publishing_jobs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  connection_id uuid not null references public.social_connections(id) on delete restrict,
  created_by_user_id uuid not null references auth.users(id) on delete restrict,
  storage_path text not null,
  file_name text not null,
  caption text not null check (char_length(caption) between 1 and 2200),
  privacy_level text not null check (privacy_level in ('PUBLIC_TO_EVERYONE','MUTUAL_FOLLOW_FRIENDS','FOLLOWER_OF_CREATOR','SELF_ONLY')),
  disable_comment boolean not null default false,
  disable_duet boolean not null default false,
  disable_stitch boolean not null default false,
  status text not null default 'PROCESSING' check (status in ('PROCESSING','SUCCEEDED','FAILED')),
  composio_publish_id text,
  external_post_id text,
  external_post_url text,
  error_message text,
  provider_response jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index tiktok_publishing_jobs_workspace_idx
  on public.tiktok_publishing_jobs (workspace_id, created_at desc);

create trigger tiktok_publishing_jobs_set_updated_at
before update on public.tiktok_publishing_jobs
for each row execute function public.set_updated_at();

alter table public.tiktok_publishing_jobs enable row level security;

create policy tiktok_publishing_jobs_select_member on public.tiktok_publishing_jobs
for select using (public.is_workspace_member(workspace_id));

create policy tiktok_publishing_jobs_insert_editor on public.tiktok_publishing_jobs
for insert with check (
  created_by_user_id = auth.uid()
  and public.has_workspace_role(workspace_id, array['OWNER','ADMIN','EDITOR']::public.workspace_role[])
);

comment on table public.tiktok_publishing_jobs is 'Tracks direct TikTok Content Posting API requests. OAuth tokens remain in Composio.';
