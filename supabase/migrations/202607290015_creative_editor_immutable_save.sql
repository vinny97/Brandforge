-- E5 durable, idempotent immutable saves from canonical working documents.
create table public.creative_editor_save_jobs (
  id uuid primary key,
  idempotency_key text not null unique
    check (char_length(idempotency_key) between 32 and 180),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  project_id uuid not null references public.creative_projects(id) on delete cascade,
  working_document_id uuid not null
    references public.editable_creative_documents(id) on delete restrict,
  expected_revision bigint not null check (expected_revision >= 0),
  visual_checksum text not null check (visual_checksum ~ '^[0-9a-f]{64}$'),
  status text not null check (
    status in ('RESERVED','PROCESSING','COMPLETED','FAILED')
  ),
  creative_version_id uuid not null,
  saved_document_id uuid not null,
  final_asset_id uuid not null,
  operation_summary text not null check (char_length(operation_summary) between 1 and 500),
  failure_code text,
  user_message text,
  created_by uuid not null references auth.users(id) on delete restrict,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index creative_editor_save_jobs_project_idx
  on public.creative_editor_save_jobs(project_id, created_at desc);
create index creative_editor_save_jobs_document_idx
  on public.creative_editor_save_jobs(working_document_id, expected_revision);

create trigger creative_editor_save_jobs_set_updated_at
before update on public.creative_editor_save_jobs
for each row execute function public.set_updated_at();

alter table public.creative_editor_save_jobs enable row level security;

create policy creative_editor_save_jobs_select_member
on public.creative_editor_save_jobs
for select using (public.is_workspace_member(workspace_id));

create or replace function public.complete_creative_editor_save(
  p_job_id uuid,
  p_version jsonb,
  p_saved_document jsonb,
  p_working_document jsonb,
  p_saved_document_checksum text,
  p_visual_checksum text,
  p_working_document_checksum text,
  p_qa jsonb
) returns table (
  creative_version_id uuid,
  editable_document_id uuid,
  version_number integer,
  working_document_json jsonb
)
language plpgsql security definer set search_path = public as $$
declare
  save_job public.creative_editor_save_jobs%rowtype;
  original_current_version_id uuid;
  original_approved_by_user_id uuid;
  next_version_number integer;
begin
  select * into save_job
  from public.creative_editor_save_jobs
  where id = p_job_id
  for update;
  if not found then raise exception 'creative_editor_save_job_not_found'; end if;

  if save_job.status = 'COMPLETED' then
    select version_number into next_version_number
    from public.creative_versions where id = save_job.creative_version_id;
    return query
      select save_job.creative_version_id, save_job.saved_document_id,
        next_version_number,
        document_json
      from public.editable_creative_documents
      where id = save_job.working_document_id;
    return;
  end if;
  if save_job.status <> 'PROCESSING'
  then raise exception 'creative_editor_save_job_not_processing'; end if;

  if p_version->>'id' <> save_job.creative_version_id::text
    or p_version->>'projectId' <> save_job.project_id::text
    or p_saved_document->>'id' <> save_job.saved_document_id::text
    or p_saved_document->>'savedCreativeVersionId'
      <> save_job.creative_version_id::text
    or p_saved_document->>'baseCreativeVersionId'
      <> save_job.creative_version_id::text
    or p_saved_document->>'status' <> 'SAVED'
    or p_working_document->>'id' <> save_job.working_document_id::text
    or (p_working_document->>'revision')::bigint
      <> save_job.expected_revision + 1
    or p_working_document->>'baseCreativeVersionId'
      <> save_job.creative_version_id::text
    or p_working_document->>'status' <> 'WORKING'
  then raise exception 'creative_editor_save_identity_invalid'; end if;

  if not exists (
    select 1 from public.editable_creative_documents document
    where document.id = save_job.working_document_id
      and document.workspace_id = save_job.workspace_id
      and document.brand_id = save_job.brand_id
      and document.project_id = save_job.project_id
      and document.status = 'WORKING'
      and document.revision = save_job.expected_revision
  ) then raise exception 'EDITABLE_DOCUMENT_CONFLICT'; end if;

  select current_version_id, approved_by_user_id
  into original_current_version_id, original_approved_by_user_id
  from public.creative_projects
  where id = save_job.project_id
    and workspace_id = save_job.workspace_id
    and brand_id = save_job.brand_id
  for update;
  if not found then raise exception 'creative_editor_save_project_mismatch'; end if;

  select coalesce(max(version_number), 0) + 1
  into next_version_number
  from public.creative_versions
  where project_id = save_job.project_id;

  insert into public.creative_versions (
    id, project_id, version_number, change_type, parent_version_id,
    headline, supporting_copy, call_to_action, caption, hashtags,
    creative_brief, template_key, render_options, source_image_asset_id,
    source_asset_ids, final_asset_id, output_asset_ids, recipe_key,
    generation_provider, text_model, image_model, copy_prompt, image_prompt,
    generation_metadata, negative_constraints, prompt_template_version,
    prompt_hash, output_schema_version, created_by_user_id
  ) values (
    save_job.creative_version_id,
    save_job.project_id,
    next_version_number,
    'EDITOR_EDIT',
    (p_version->>'parentVersionId')::uuid,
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
    save_job.final_asset_id,
    array[save_job.final_asset_id],
    nullif(p_version->>'recipeKey', ''),
    'brandforge-editor',
    null,
    null,
    null,
    null,
    coalesce(p_version->'generationMetadata', '{}'::jsonb),
    coalesce(
      array(select jsonb_array_elements_text(p_version->'negativeConstraints')),
      '{}'::text[]
    ),
    nullif(p_version->>'promptTemplateVersion', ''),
    nullif(p_version->>'promptHash', ''),
    'editable-creative-document-v1',
    save_job.created_by
  );

  -- The legacy insert trigger selects every new version. Editor saves are
  -- intentionally non-selecting until the user takes an explicit action.
  update public.creative_projects
  set current_version_id = original_current_version_id,
      approved_by_user_id = original_approved_by_user_id,
      updated_at = now()
  where id = save_job.project_id;

  insert into public.editable_creative_documents (
    id, workspace_id, brand_id, project_id, base_creative_version_id,
    saved_creative_version_id, generated_document_id, parent_document_id,
    status, schema_version, template_id, template_version, renderer_version,
    width, height, revision, document_json, document_checksum,
    visual_checksum, created_by, updated_by, created_at, updated_at
  ) values (
    save_job.saved_document_id, save_job.workspace_id, save_job.brand_id,
    save_job.project_id, save_job.creative_version_id,
    save_job.creative_version_id,
    (p_saved_document->>'generatedDocumentId')::uuid,
    nullif(p_saved_document->>'parentDocumentId', '')::uuid,
    'SAVED', (p_saved_document->>'schemaVersion')::integer,
    p_saved_document#>>'{template,id}',
    (p_saved_document#>>'{template,version}')::integer,
    p_saved_document->>'rendererVersion',
    (p_saved_document#>>'{format,width}')::integer,
    (p_saved_document#>>'{format,height}')::integer,
    (p_saved_document->>'revision')::bigint,
    p_saved_document, p_saved_document_checksum, p_visual_checksum,
    save_job.created_by, save_job.created_by,
    (p_saved_document->>'createdAt')::timestamptz,
    (p_saved_document->>'updatedAt')::timestamptz
  );

  insert into public.creative_qa_results (
    creative_version_id, category, score, passed, issues,
    recommendations, evaluator
  ) values (
    save_job.creative_version_id, 'TECHNICAL_RENDER',
    (p_qa->>'score')::numeric, (p_qa->>'passed')::boolean,
    coalesce(p_qa->'issues', '[]'::jsonb),
    '[]'::jsonb, 'brandforge-editor-v1'
  );

  insert into public.template_render_qa_results (
    workspace_id, brand_id, creative_version_id, template_id,
    template_version, render_metadata, passed, score, issues
  ) values (
    save_job.workspace_id, save_job.brand_id, save_job.creative_version_id,
    p_saved_document#>>'{template,id}',
    (p_saved_document#>>'{template,version}')::integer,
    coalesce(p_qa->'renderMetadata', '{}'::jsonb),
    (p_qa->>'passed')::boolean, (p_qa->>'score')::numeric,
    coalesce(p_qa->'issues', '[]'::jsonb)
  );

  update public.editable_creative_documents
  set base_creative_version_id = save_job.creative_version_id,
      parent_document_id = save_job.saved_document_id,
      revision = save_job.expected_revision + 1,
      document_json = p_working_document,
      document_checksum = p_working_document_checksum,
      visual_checksum = p_visual_checksum,
      updated_by = save_job.created_by,
      updated_at = (p_working_document->>'updatedAt')::timestamptz
  where id = save_job.working_document_id
    and revision = save_job.expected_revision
    and status = 'WORKING';
  if not found then raise exception 'EDITABLE_DOCUMENT_CONFLICT'; end if;

  update public.creative_editor_save_jobs
  set status = 'COMPLETED', failure_code = null, user_message = null,
      completed_at = now(), updated_at = now()
  where id = save_job.id;

  return query
    select save_job.creative_version_id, save_job.saved_document_id,
      next_version_number, p_working_document;
end $$;

revoke all on function public.complete_creative_editor_save(
  uuid, jsonb, jsonb, jsonb, text, text, text, jsonb
) from public, anon, authenticated;
grant execute on function public.complete_creative_editor_save(
  uuid, jsonb, jsonb, jsonb, text, text, text, jsonb
) to service_role;

create or replace function public.select_creative_editor_version(
  p_project_id uuid,
  p_version_id uuid,
  p_action text,
  p_post_id uuid default null,
  p_confirm_approval_invalidation boolean default false
) returns table (
  project_id uuid,
  version_id uuid,
  post_id uuid,
  approval_invalidated boolean
)
language plpgsql security definer set search_path = public as $$
declare
  selected_project public.creative_projects%rowtype;
  selected_post public.social_posts%rowtype;
  invalidated boolean := false;
begin
  select * into selected_project
  from public.creative_projects where id = p_project_id for update;
  if not found then raise exception 'creative_editor_project_not_found'; end if;
  if not exists (
    select 1 from public.creative_versions version
    join public.editable_creative_documents document
      on document.saved_creative_version_id = version.id
     and document.status = 'SAVED'
    where version.id = p_version_id
      and version.project_id = p_project_id
      and (
        exists (
          select 1 from public.creative_qa_results qa
          where qa.creative_version_id = version.id
            and qa.category = 'TECHNICAL_RENDER'
            and qa.passed
        )
        or exists (
          select 1 from public.template_render_qa_results qa
          where qa.creative_version_id = version.id
            and qa.passed
        )
      )
  ) then raise exception 'creative_editor_version_not_qa_approved'; end if;

  if p_action = 'MAKE_CURRENT' then
    update public.creative_projects
    set current_version_id = p_version_id,
        approved_by_user_id = null,
        updated_at = now()
    where id = p_project_id;
    return query select p_project_id, p_version_id, null::uuid, false;
    return;
  end if;

  if p_action <> 'REPLACE_POST' or p_post_id is null
  then raise exception 'creative_editor_version_action_invalid'; end if;
  select * into selected_post from public.social_posts
  where id = p_post_id and project_id = p_project_id for update;
  if not found then raise exception 'creative_editor_post_not_found'; end if;
  if selected_post.status in ('PUBLISHING','PUBLISHED','CANCELLED')
  then raise exception 'creative_editor_post_cannot_be_replaced'; end if;
  if selected_post.status in ('APPROVED','SCHEDULED') then
    if not p_confirm_approval_invalidation
    then raise exception 'creative_editor_confirmation_required'; end if;
    invalidated := true;
  end if;

  update public.social_posts
  set version_id = p_version_id,
      status = case
        when invalidated then 'NEEDS_APPROVAL'::public.social_post_status
        else status
      end,
      approved_by_user_id = case when invalidated then null else approved_by_user_id end,
      approved_at = case when invalidated then null else approved_at end,
      updated_at = now()
  where id = p_post_id;

  update public.campaign_execution_slots
  set creative_version_id = p_version_id,
      status = case when invalidated then 'NEEDS_APPROVAL' else status end,
      user_modified_at = now(),
      updated_at = now()
  where social_post_id = p_post_id;

  return query select p_project_id, p_version_id, p_post_id, invalidated;
end $$;

revoke all on function public.select_creative_editor_version(
  uuid, uuid, text, uuid, boolean
) from public, anon, authenticated;
grant execute on function public.select_creative_editor_version(
  uuid, uuid, text, uuid, boolean
) to service_role;
