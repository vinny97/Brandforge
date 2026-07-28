-- Atomic, idempotent activation for a reviewed Campaign preview.

create table if not exists public.campaign_activity_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  event_type text not null,
  message text not null,
  metadata jsonb not null default '{}'::jsonb
    check (jsonb_typeof(metadata) = 'object'),
  created_by_user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists campaign_activity_events_campaign_created_idx
  on public.campaign_activity_events(campaign_id, created_at desc);

alter table public.campaign_activity_events enable row level security;

create policy campaign_activity_events_select_member
  on public.campaign_activity_events for select
  using (public.is_workspace_member(workspace_id));

create policy campaign_activity_events_write_editor
  on public.campaign_activity_events for all
  using (public.has_workspace_role(
    workspace_id,
    array['OWNER','ADMIN','EDITOR']::public.workspace_role[]
  ))
  with check (public.has_workspace_role(
    workspace_id,
    array['OWNER','ADMIN','EDITOR']::public.workspace_role[]
  ));

create or replace function public.activate_campaign_preview(
  p_campaign_id uuid,
  p_workspace_id uuid,
  p_brand_id uuid,
  p_actor_id uuid
)
returns jsonb
language plpgsql
set search_path = public
as $$
declare
  campaign_row public.campaigns%rowtype;
  preview_count integer;
  slot_count integer;
  estimated_monthly_credits integer;
begin
  select * into campaign_row
  from public.campaigns
  where id = p_campaign_id
    and workspace_id = p_workspace_id
    and brand_id = p_brand_id
  for update;

  if not found then
    raise exception 'Campaign was not found.' using errcode = 'P0001';
  end if;

  if campaign_row.status = 'ACTIVE' then
    select count(*) into slot_count
    from public.campaign_execution_slots
    where campaign_id = campaign_row.id;
    return jsonb_build_object(
      'campaignId', campaign_row.id,
      'status', campaign_row.status,
      'slotCount', slot_count,
      'alreadyActive', true
    );
  end if;

  if campaign_row.status not in ('DRAFT', 'PLANNING', 'REVIEW', 'APPROVED') then
    raise exception 'Campaign cannot be activated from status %.', campaign_row.status
      using errcode = 'P0001';
  end if;

  select count(*) into preview_count
  from public.campaign_items ci
  where ci.campaign_id = campaign_row.id
    and ci.status = 'PLANNED'
    and ci.campaign_channel_id is not null
    and ci.preview_scheduled_for is not null;
  if preview_count = 0 then
    raise exception 'Review at least one preview item before activating this campaign.'
      using errcode = 'P0001';
  end if;

  if exists (
    select 1
    from public.campaign_channels cc
    where cc.campaign_id = campaign_row.id
      and (
        cc.status = 'BLOCKED'
        or cardinality(cc.formats) = 0
        or (
          cc.effective_publishing_mode = 'AUTOPILOT'
          and (
            cc.provider <> 'INSTAGRAM'
            or not exists (
              select 1 from public.social_connections sc
              where sc.id = cc.connection_id
                and sc.workspace_id = campaign_row.workspace_id
                and sc.provider = cc.provider
                and sc.status = 'ACTIVE'
            )
          )
        )
      )
  ) then
    raise exception 'One or more selected channels no longer meet their publishing capability.'
      using errcode = 'P0001';
  end if;

  estimated_monthly_credits := coalesce(
    nullif(campaign_row.credit_estimate ->> 'monthlyCredits', '')::integer,
    0
  );
  if campaign_row.monthly_credit_cap is not null
    and estimated_monthly_credits > campaign_row.monthly_credit_cap then
    raise exception 'Campaign estimate of % credits exceeds its monthly cap of % credits.',
      estimated_monthly_credits, campaign_row.monthly_credit_cap
      using errcode = 'P0001';
  end if;

  insert into public.campaign_execution_slots (
    workspace_id, brand_id, campaign_id, campaign_channel_id, campaign_item_id,
    scheduled_for, local_schedule_key, slot_revision, idempotency_key, status,
    format, effective_publishing_mode, metadata
  )
  select
    campaign_row.workspace_id,
    campaign_row.brand_id,
    campaign_row.id,
    ci.campaign_channel_id,
    ci.id,
    ci.preview_scheduled_for,
    concat('preview:', ci.id),
    1,
    concat('campaign-slot:', ci.campaign_channel_id, ':preview:', ci.id, ':r1'),
    'PROPOSED',
    ci.creative_type,
    cc.effective_publishing_mode,
    ci.preview_metadata
  from public.campaign_items ci
  join public.campaign_channels cc
    on cc.id = ci.campaign_channel_id
    and cc.campaign_id = campaign_row.id
  where ci.campaign_id = campaign_row.id
    and ci.status = 'PLANNED'
    and ci.preview_scheduled_for is not null
  on conflict (campaign_channel_id, local_schedule_key, slot_revision) do nothing;

  select count(*) into slot_count
  from public.campaign_execution_slots
  where campaign_id = campaign_row.id;

  -- Preserve the Campaign state-machine path inside this atomic activation.
  if campaign_row.status = 'DRAFT' then
    update public.campaigns set status = 'PLANNING' where id = campaign_row.id;
    campaign_row.status := 'PLANNING';
  end if;
  if campaign_row.status = 'PLANNING' then
    update public.campaigns set status = 'REVIEW' where id = campaign_row.id;
    campaign_row.status := 'REVIEW';
  end if;
  if campaign_row.status = 'REVIEW' then
    update public.campaigns set status = 'APPROVED' where id = campaign_row.id;
  end if;
  update public.campaigns set status = 'ACTIVE' where id = campaign_row.id;

  update public.campaign_channels
  set status = case when status = 'DRAFT' then 'ACTIVE' else status end
  where campaign_id = campaign_row.id;

  insert into public.campaign_activity_events (
    workspace_id, brand_id, campaign_id, event_type, message, metadata,
    created_by_user_id
  ) values (
    campaign_row.workspace_id,
    campaign_row.brand_id,
    campaign_row.id,
    'ACTIVATED',
    'Campaign activated. Preview slots are ready for generation.',
    jsonb_build_object(
      'slotCount', slot_count,
      'monthlyCredits', estimated_monthly_credits
    ),
    p_actor_id
  );

  return jsonb_build_object(
    'campaignId', campaign_row.id,
    'status', 'ACTIVE',
    'slotCount', slot_count,
    'alreadyActive', false
  );
end;
$$;
