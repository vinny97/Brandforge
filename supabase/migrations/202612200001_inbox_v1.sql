-- Unified social inbox: conversations and comments from connected channels.
-- Provider tokens remain in Composio; this stores only thread/message content
-- and identifiers needed to reply.

create table if not exists public.inbox_threads (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  connection_id uuid references public.social_connections(id) on delete set null,
  provider public.social_provider not null,
  kind text not null check (kind in ('MESSAGE', 'COMMENT', 'REVIEW')),
  dedupe_key text not null,
  external_thread_id text,
  subject text check (subject is null or char_length(subject) <= 240),
  last_message_preview text check (last_message_preview is null or char_length(last_message_preview) <= 500),
  participant_external_id text,
  participant_name text check (participant_name is null or char_length(participant_name) <= 160),
  participant_avatar_url text,
  status text not null default 'OPEN' check (status in ('OPEN', 'RESOLVED')),
  unread_count integer not null default 0 check (unread_count >= 0),
  sentiment text not null default 'UNKNOWN'
    check (sentiment in ('POSITIVE', 'NEUTRAL', 'NEGATIVE', 'QUESTION', 'UNKNOWN')),
  requires_attention boolean not null default false,
  ai_draft text check (ai_draft is null or char_length(ai_draft) <= 2000),
  last_message_at timestamptz,
  last_inbound_at timestamptz,
  external_post_url text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, dedupe_key)
);

create table if not exists public.inbox_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.inbox_threads(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  external_message_id text not null,
  direction text not null check (direction in ('INBOUND', 'OUTBOUND')),
  body text not null check (char_length(body) <= 4000),
  author_external_id text,
  author_name text check (author_name is null or char_length(author_name) <= 160),
  permalink text,
  parent_external_id text,
  sent_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (thread_id, external_message_id)
);

create index if not exists inbox_threads_workspace_idx
  on public.inbox_threads (workspace_id, kind, last_message_at desc);
create index if not exists inbox_threads_attention_idx
  on public.inbox_threads (workspace_id, status, requires_attention)
  where status = 'OPEN';
create index if not exists inbox_messages_thread_idx
  on public.inbox_messages (thread_id, sent_at asc);
create index if not exists inbox_messages_workspace_idx
  on public.inbox_messages (workspace_id, created_at desc);

drop trigger if exists inbox_threads_set_updated_at on public.inbox_threads;
create trigger inbox_threads_set_updated_at
  before update on public.inbox_threads
  for each row execute function public.set_updated_at();

alter table public.inbox_threads enable row level security;
alter table public.inbox_messages enable row level security;

drop policy if exists inbox_threads_select_member on public.inbox_threads;
create policy inbox_threads_select_member on public.inbox_threads
  for select using (public.is_workspace_member(workspace_id));

drop policy if exists inbox_threads_write_editor on public.inbox_threads;
create policy inbox_threads_write_editor on public.inbox_threads
  for all using (
    public.has_workspace_role(
      workspace_id,
      array['OWNER', 'ADMIN', 'EDITOR']::public.workspace_role[]
    )
  )
  with check (
    public.has_workspace_role(
      workspace_id,
      array['OWNER', 'ADMIN', 'EDITOR']::public.workspace_role[]
    )
  );

drop policy if exists inbox_messages_select_member on public.inbox_messages;
create policy inbox_messages_select_member on public.inbox_messages
  for select using (public.is_workspace_member(workspace_id));

drop policy if exists inbox_messages_write_editor on public.inbox_messages;
create policy inbox_messages_write_editor on public.inbox_messages
  for all using (
    public.has_workspace_role(
      workspace_id,
      array['OWNER', 'ADMIN', 'EDITOR']::public.workspace_role[]
    )
  )
  with check (
    public.has_workspace_role(
      workspace_id,
      array['OWNER', 'ADMIN', 'EDITOR']::public.workspace_role[]
    )
  );

-- Lightweight sync status for the Inbox without touching provider metadata.
alter table public.social_connections
  add column if not exists inbox_last_synced_at timestamptz,
  add column if not exists inbox_last_sync_error text;

comment on table public.inbox_threads is
  'Unified social inbox threads: Instagram/Facebook messages and comments. Provider tokens remain in Composio.';
comment on table public.inbox_messages is
  'Inbound and outbound inbox messages. Outbound rows are created only after a user sends a reply.';
comment on column public.inbox_threads.ai_draft is
  'Optional AI-suggested reply. Never sent automatically; a workspace editor must review and send it.';
