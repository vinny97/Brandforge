-- E4 durable editor autosave and operation history.
alter table public.editable_creative_documents
  add column updated_by uuid references auth.users(id) on delete restrict;

update public.editable_creative_documents
set updated_by = created_by
where updated_by is null;

alter table public.editable_creative_documents
  alter column updated_by set not null;

create or replace function public.set_editable_document_updated_by()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.updated_by is null then new.updated_by := new.created_by; end if;
  return new;
end $$;

create trigger editable_creative_documents_set_updated_by
before insert on public.editable_creative_documents
for each row execute function public.set_editable_document_updated_by();

create table public.creative_edit_operation_batches (
  id uuid primary key,
  document_id uuid not null
    references public.editable_creative_documents(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  project_id uuid not null references public.creative_projects(id) on delete cascade,
  source text not null check (
    source in ('DIRECT','UNDO','REDO','RESET_LAYER','RESET_DOCUMENT')
  ),
  related_batch_id uuid
    references public.creative_edit_operation_batches(id) on delete set null,
  summary text not null check (char_length(summary) between 1 and 240),
  operations jsonb not null check (
    jsonb_typeof(operations) = 'array'
    and jsonb_array_length(operations) between 1 and 100
    and pg_column_size(operations) <= 262144
  ),
  inverse_operations jsonb not null check (
    jsonb_typeof(inverse_operations) = 'array'
    and jsonb_array_length(inverse_operations) between 1 and 100
    and pg_column_size(inverse_operations) <= 262144
  ),
  actor_id uuid not null references auth.users(id) on delete restrict,
  resulting_revision bigint not null check (resulting_revision > 0),
  created_at timestamptz not null default now()
);

create index creative_edit_batches_document_history_idx
  on public.creative_edit_operation_batches(
    document_id,
    resulting_revision desc,
    created_at desc
  );
create index creative_edit_batches_project_history_idx
  on public.creative_edit_operation_batches(project_id, created_at desc);

create or replace function public.creative_edit_batch_tenant_check()
returns trigger language plpgsql set search_path = public as $$
begin
  if not exists (
    select 1
    from public.editable_creative_documents document
    where document.id = new.document_id
      and document.workspace_id = new.workspace_id
      and document.brand_id = new.brand_id
      and document.project_id = new.project_id
  ) then
    raise exception 'creative_edit_batch_tenant_mismatch';
  end if;
  if new.related_batch_id is not null and not exists (
    select 1
    from public.creative_edit_operation_batches related
    where related.id = new.related_batch_id
      and related.document_id = new.document_id
  ) then
    raise exception 'creative_edit_batch_related_document_mismatch';
  end if;
  return new;
end $$;

create trigger creative_edit_batches_tenant_check
before insert or update
on public.creative_edit_operation_batches
for each row execute function public.creative_edit_batch_tenant_check();

alter table public.creative_edit_operation_batches enable row level security;

create policy creative_edit_batches_select_member
on public.creative_edit_operation_batches
for select using (public.is_workspace_member(workspace_id));

-- The API uses the service role after explicit workspace authorization. Direct
-- browser writes are deliberately unavailable so operation history cannot
-- bypass document validation.

create or replace function public.autosave_editable_creative_document(
  p_document_id uuid,
  p_expected_revision bigint,
  p_document jsonb,
  p_batches jsonb,
  p_actor_id uuid,
  p_document_checksum text,
  p_visual_checksum text
) returns table (
  document_json jsonb,
  revision bigint,
  duplicate boolean
)
language plpgsql security definer set search_path = public as $$
declare
  current_document public.editable_creative_documents%rowtype;
  next_revision bigint := p_expected_revision + 1;
  now_value timestamptz := now();
  next_document jsonb;
  batch jsonb;
  supplied_batch_count integer;
  duplicate_batch_count integer;
begin
  if jsonb_typeof(p_document) <> 'object'
    or pg_column_size(p_document) > 262144
    or jsonb_typeof(p_batches) <> 'array'
    or jsonb_array_length(p_batches) not between 1 and 25
  then
    raise exception 'editable_document_autosave_payload_invalid';
  end if;

  supplied_batch_count := jsonb_array_length(p_batches);
  select count(*)::integer
  into duplicate_batch_count
  from jsonb_array_elements(p_batches) requested
  join public.creative_edit_operation_batches existing
    on existing.id = (requested->>'id')::uuid
   and existing.document_id = p_document_id;

  if duplicate_batch_count = supplied_batch_count then
    select *
    into current_document
    from public.editable_creative_documents
    where id = p_document_id;
    if not found then raise exception 'editable_document_not_found'; end if;
    return query
      select current_document.document_json, current_document.revision, true;
    return;
  elsif duplicate_batch_count > 0 then
    raise exception 'editable_document_partial_duplicate_batch';
  end if;

  if (p_document->>'revision')::bigint <> next_revision
    or p_document->>'status' <> 'WORKING'
    or p_document->>'updatedBy' <> p_actor_id::text
  then
    raise exception 'editable_document_autosave_identity_invalid';
  end if;
  next_document := p_document;

  update public.editable_creative_documents
  set revision = next_revision,
      status = 'WORKING',
      document_json = next_document,
      document_checksum = p_document_checksum,
      visual_checksum = p_visual_checksum,
      updated_by = p_actor_id,
      updated_at = now_value
  where id = p_document_id
    and status = 'WORKING'
    and revision = p_expected_revision
  returning * into current_document;

  if not found then raise exception 'EDITABLE_DOCUMENT_CONFLICT'; end if;

  for batch in select * from jsonb_array_elements(p_batches)
  loop
    insert into public.creative_edit_operation_batches (
      id, document_id, workspace_id, brand_id, project_id, source,
      related_batch_id, summary, operations, inverse_operations,
      actor_id, resulting_revision, created_at
    ) values (
      (batch->>'id')::uuid,
      p_document_id,
      current_document.workspace_id,
      current_document.brand_id,
      current_document.project_id,
      batch->>'source',
      nullif(batch->>'relatedBatchId', '')::uuid,
      batch->>'summary',
      batch->'operations',
      batch->'inverseOperations',
      p_actor_id,
      next_revision,
      coalesce((batch->>'createdAt')::timestamptz, now_value)
    );
  end loop;

  return query select next_document, next_revision, false;
end $$;

revoke all on function public.autosave_editable_creative_document(
  uuid, bigint, jsonb, jsonb, uuid, text, text
) from public, anon, authenticated;
grant execute on function public.autosave_editable_creative_document(
  uuid, bigint, jsonb, jsonb, uuid, text, text
) to service_role;
