-- Optional, private search index. All access goes through authenticated server actions.
create extension if not exists vector with schema extensions;
set search_path = public, extensions;
create table if not exists public.brand_references (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  note text not null check (char_length(note) between 3 and 500),
  embedding vector(1536) not null,
  created_at timestamptz not null default now(),
  unique(workspace_id,brand_id,note)
);
alter table public.brand_references enable row level security;
revoke all on public.brand_references from anon,authenticated;
grant select,insert,update,delete on public.brand_references to service_role;
create or replace function public.related_brand_references(w uuid,b uuid,q vector)
returns table(note text) language sql stable security invoker set search_path = public, extensions as $$
 select r.note from public.brand_references r
 where r.workspace_id=w and r.brand_id=b
 order by r.embedding <=> q limit 5
$$;
revoke all on function public.related_brand_references(uuid,uuid,vector) from public,anon,authenticated;
grant execute on function public.related_brand_references(uuid,uuid,vector) to service_role;
reset search_path;
