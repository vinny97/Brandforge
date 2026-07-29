-- E1 structured creative documents. Fabric/browser state is deliberately absent.
create table public.editable_creative_documents (
  id uuid primary key,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  project_id uuid not null references public.creative_projects(id) on delete cascade,
  base_creative_version_id uuid not null references public.creative_versions(id) on delete restrict,
  saved_creative_version_id uuid references public.creative_versions(id) on delete restrict,
  generated_document_id uuid not null,
  parent_document_id uuid,
  status text not null check (status in ('WORKING','SAVED','SUPERSEDED')),
  schema_version integer not null check (schema_version = 1),
  template_id text not null check (template_id ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  template_version integer not null check (template_version > 0),
  renderer_version text not null check (renderer_version = 'sharp-svg-v2'),
  width integer not null check (width > 0 and width <= 4000),
  height integer not null check (height > 0 and height <= 4000),
  revision bigint not null default 0 check (revision >= 0),
  document_json jsonb not null
    check (
      jsonb_typeof(document_json) = 'object'
      and pg_column_size(document_json) <= 262144
    ),
  document_checksum text not null check (document_checksum ~ '^[0-9a-f]{64}$'),
  visual_checksum text not null check (visual_checksum ~ '^[0-9a-f]{64}$'),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (status = 'SAVED' and saved_creative_version_id is not null)
    or (status <> 'SAVED' and saved_creative_version_id is null)
  )
);

alter table public.editable_creative_documents
  add constraint editable_creative_documents_generated_fk
  foreign key (generated_document_id)
  references public.editable_creative_documents(id)
  on delete restrict
  deferrable initially deferred;

alter table public.editable_creative_documents
  add constraint editable_creative_documents_parent_fk
  foreign key (parent_document_id)
  references public.editable_creative_documents(id)
  on delete restrict;

create unique index editable_creative_documents_saved_version_idx
  on public.editable_creative_documents(saved_creative_version_id)
  where saved_creative_version_id is not null;
create unique index editable_creative_documents_one_working_draft_idx
  on public.editable_creative_documents(project_id)
  where status = 'WORKING';
create index editable_creative_documents_project_history_idx
  on public.editable_creative_documents(project_id, created_at desc);
create index editable_creative_documents_workspace_updated_idx
  on public.editable_creative_documents(workspace_id, updated_at desc);

create or replace function public.editable_creative_document_tenant_check()
returns trigger language plpgsql set search_path = public as $$
begin
  if not exists (
    select 1 from public.creative_projects p
    where p.id = new.project_id
      and p.workspace_id = new.workspace_id
      and p.brand_id = new.brand_id
  ) then raise exception 'editable_document_project_tenant_mismatch'; end if;
  if not exists (
    select 1 from public.creative_versions v
    where v.id = new.base_creative_version_id
      and v.project_id = new.project_id
  ) then raise exception 'editable_document_base_version_mismatch'; end if;
  if new.saved_creative_version_id is not null and not exists (
    select 1 from public.creative_versions v
    where v.id = new.saved_creative_version_id
      and v.project_id = new.project_id
  ) then raise exception 'editable_document_saved_version_mismatch'; end if;
  if new.generated_document_id <> new.id and not exists (
    select 1 from public.editable_creative_documents generated
    where generated.id = new.generated_document_id
      and generated.workspace_id = new.workspace_id
      and generated.brand_id = new.brand_id
      and generated.project_id = new.project_id
      and generated.status = 'SAVED'
  ) then raise exception 'editable_document_generated_reference_mismatch'; end if;
  if new.parent_document_id is not null and not exists (
    select 1 from public.editable_creative_documents parent
    where parent.id = new.parent_document_id
      and parent.workspace_id = new.workspace_id
      and parent.brand_id = new.brand_id
      and parent.project_id = new.project_id
  ) then raise exception 'editable_document_parent_reference_mismatch'; end if;
  if new.document_json->>'id' <> new.id::text
    or new.document_json->>'workspaceId' <> new.workspace_id::text
    or new.document_json->>'brandId' <> new.brand_id::text
    or new.document_json->>'projectId' <> new.project_id::text
    or new.document_json->>'baseCreativeVersionId' <> new.base_creative_version_id::text
  then raise exception 'editable_document_json_identity_mismatch'; end if;
  return new;
end $$;

create trigger editable_creative_documents_tenant_check
before insert or update of workspace_id, brand_id, project_id,
  base_creative_version_id, saved_creative_version_id, document_json
on public.editable_creative_documents
for each row execute function public.editable_creative_document_tenant_check();

create or replace function public.protect_saved_editable_creative_document()
returns trigger language plpgsql set search_path = public as $$
begin
  if old.status = 'SAVED' then
    raise exception 'saved_editable_document_is_immutable';
  end if;
  return new;
end $$;

create trigger editable_creative_documents_protect_saved_update
before update or delete on public.editable_creative_documents
for each row execute function public.protect_saved_editable_creative_document();

create trigger editable_creative_documents_set_updated_at
before update on public.editable_creative_documents
for each row execute function public.set_updated_at();

alter table public.editable_creative_documents enable row level security;

create policy editable_creative_documents_select_member
on public.editable_creative_documents
for select using (public.is_workspace_member(workspace_id));

create policy editable_creative_documents_insert_editor
on public.editable_creative_documents
for insert with check (
  public.has_workspace_role(
    workspace_id,
    array['OWNER','ADMIN','EDITOR']::public.workspace_role[]
  )
);

create policy editable_creative_documents_update_editor
on public.editable_creative_documents
for update using (
  status = 'WORKING'
  and public.has_workspace_role(
    workspace_id,
    array['OWNER','ADMIN','EDITOR']::public.workspace_role[]
  )
) with check (
  status in ('WORKING','SUPERSEDED')
  and public.has_workspace_role(
    workspace_id,
    array['OWNER','ADMIN','EDITOR']::public.workspace_role[]
  )
);

-- One transaction creates the immutable version and its generated document.
-- The caller creates both UUIDs and computes both checksums before this call.
create or replace function public.create_creative_version_with_generated_document(
  p_version jsonb,
  p_document jsonb,
  p_document_checksum text,
  p_visual_checksum text
) returns table (creative_version_id uuid, editable_document_id uuid)
language plpgsql security definer set search_path = public as $$
declare
  version_id uuid := (p_version->>'id')::uuid;
  document_id uuid := (p_document->>'id')::uuid;
  project_id uuid := (p_version->>'projectId')::uuid;
  workspace_id uuid := (p_document->>'workspaceId')::uuid;
  brand_id uuid := (p_document->>'brandId')::uuid;
begin
  if pg_column_size(p_version) > 65536 or pg_column_size(p_document) > 262144
  then raise exception 'editable_document_transaction_payload_too_large'; end if;
  if p_document->>'status' <> 'SAVED'
    or p_document->>'baseCreativeVersionId' <> version_id::text
    or p_document->>'savedCreativeVersionId' <> version_id::text
    or p_document->>'generatedDocumentId' <> document_id::text
    or p_document->>'projectId' <> project_id::text
  then raise exception 'generated_editable_document_identity_mismatch'; end if;
  if not exists (
    select 1 from public.creative_projects p
    where p.id = project_id
      and p.workspace_id = workspace_id
      and p.brand_id = brand_id
  ) then raise exception 'generated_editable_document_tenant_mismatch'; end if;

  insert into public.creative_versions (
    id, project_id, version_number, change_type, parent_version_id,
    headline, supporting_copy, call_to_action, caption, hashtags,
    creative_brief, template_key, render_options, source_image_asset_id,
    source_asset_ids, final_asset_id, output_asset_ids, recipe_key,
    generation_provider, text_model, image_model, copy_prompt, image_prompt,
    generation_metadata, negative_constraints, prompt_template_version,
    prompt_hash, output_schema_version, created_by_user_id
  ) values (
    version_id,
    project_id,
    (p_version->>'versionNumber')::integer,
    coalesce(p_version->>'changeType', 'INITIAL'),
    nullif(p_version->>'parentVersionId', '')::uuid,
    p_version->>'headline',
    nullif(p_version->>'supportingCopy', ''),
    p_version->>'callToAction',
    p_version->>'caption',
    coalesce(
      array(select jsonb_array_elements_text(p_version->'hashtags')),
      '{}'::text[]
    ),
    p_version->'creativeBrief',
    p_version->>'templateKey',
    coalesce(p_version->'renderOptions', '{}'::jsonb),
    nullif(p_version->>'sourceImageAssetId', '')::uuid,
    coalesce(
      array(select jsonb_array_elements_text(p_version->'sourceAssetIds'))::uuid[],
      '{}'::uuid[]
    ),
    nullif(p_version->>'finalAssetId', '')::uuid,
    coalesce(
      array(select jsonb_array_elements_text(p_version->'outputAssetIds'))::uuid[],
      '{}'::uuid[]
    ),
    nullif(p_version->>'recipeKey', ''),
    nullif(p_version->>'generationProvider', ''),
    nullif(p_version->>'textModel', ''),
    nullif(p_version->>'imageModel', ''),
    nullif(p_version->>'copyPrompt', ''),
    nullif(p_version->>'imagePrompt', ''),
    coalesce(p_version->'generationMetadata', '{}'::jsonb),
    coalesce(
      array(select jsonb_array_elements_text(p_version->'negativeConstraints')),
      '{}'::text[]
    ),
    nullif(p_version->>'promptTemplateVersion', ''),
    nullif(p_version->>'promptHash', ''),
    nullif(p_version->>'outputSchemaVersion', ''),
    (p_version->>'createdBy')::uuid
  );

  set constraints editable_creative_documents_generated_fk deferred;
  insert into public.editable_creative_documents (
    id, workspace_id, brand_id, project_id, base_creative_version_id,
    saved_creative_version_id, generated_document_id, parent_document_id,
    status, schema_version, template_id, template_version, renderer_version,
    width, height, revision, document_json, document_checksum,
    visual_checksum, created_by, created_at, updated_at
  ) values (
    document_id, workspace_id, brand_id, project_id, version_id, version_id,
    document_id, nullif(p_document->>'parentDocumentId', '')::uuid,
    'SAVED', (p_document->>'schemaVersion')::integer,
    p_document#>>'{template,id}',
    (p_document#>>'{template,version}')::integer,
    p_document->>'rendererVersion',
    (p_document#>>'{format,width}')::integer,
    (p_document#>>'{format,height}')::integer,
    (p_document->>'revision')::bigint,
    p_document, p_document_checksum, p_visual_checksum,
    (p_document->>'createdBy')::uuid,
    (p_document->>'createdAt')::timestamptz,
    (p_document->>'updatedAt')::timestamptz
  );

  return query select version_id, document_id;
end $$;

revoke all on function public.create_creative_version_with_generated_document(
  jsonb, jsonb, text, text
) from public, anon, authenticated;
grant execute on function public.create_creative_version_with_generated_document(
  jsonb, jsonb, text, text
) to service_role;
