-- Compatibility linkage only. Legacy Autopilot reads and writes remain live.

alter table public.campaigns
  add column if not exists legacy_autopilot_plan_id uuid references public.autopilot_plans(id) on delete set null;
create unique index if not exists campaigns_legacy_autopilot_plan_idx
  on public.campaigns(legacy_autopilot_plan_id)
  where legacy_autopilot_plan_id is not null;

alter table public.autopilot_plans
  add column if not exists campaign_id uuid references public.campaigns(id) on delete set null;
create unique index if not exists autopilot_plans_campaign_idx
  on public.autopilot_plans(campaign_id)
  where campaign_id is not null;

alter table public.autopilot_content_sets
  add column if not exists campaign_id uuid references public.campaigns(id) on delete set null;
alter table public.autopilot_content_variants
  add column if not exists campaign_channel_id uuid references public.campaign_channels(id) on delete set null;
alter table public.autopilot_activity_events
  add column if not exists campaign_id uuid references public.campaigns(id) on delete set null;

insert into public.campaigns (
  workspace_id, brand_id, name, objective, description, platforms, strategy,
  status, autopilot_created, created_by_user_id, start_date, legacy_autopilot_plan_id
)
select
  p.workspace_id,
  p.brand_id,
  concat(b.name, ' Autopilot weekly plan'),
  coalesce(nullif(p.goals[1], ''), 'Build trust'),
  'Migrated from the existing Autopilot Weekly Plan.',
  coalesce(platforms.providers, '{}'),
  jsonb_build_object(
    'source', 'LEGACY_AUTOPILOT_PLAN',
    'planId', p.id,
    'businessType', p.business_type,
    'goals', p.goals,
    'brandVoiceOverride', p.brand_voice_override,
    'contentPreferences', p.content_preferences
  ),
  case p.state when 'ACTIVE' then 'ACTIVE' when 'PAUSED' then 'PAUSED' else 'DRAFT' end,
  true,
  p.created_by_user_id,
  p.activated_at::date,
  p.id
from public.autopilot_plans p
join public.brands b on b.id = p.brand_id and b.workspace_id = p.workspace_id
left join lateral (
  select array_agg(pp.provider::text order by pp.provider) as providers
  from public.autopilot_plan_platforms pp
  where pp.plan_id = p.id
) platforms on true
where not exists (
  select 1 from public.campaigns c where c.legacy_autopilot_plan_id = p.id
)
on conflict do nothing;

update public.autopilot_plans p
set campaign_id = c.id
from public.campaigns c
where c.legacy_autopilot_plan_id = p.id
  and p.campaign_id is null;

insert into public.campaign_channels (
  workspace_id, brand_id, campaign_id, provider, connection_id, status,
  requested_publishing_mode, effective_publishing_mode, capability_reason,
  formats, cadence, strategy, timezone
)
select
  p.workspace_id,
  p.brand_id,
  p.campaign_id,
  pp.provider,
  case when exists (
    select 1 from public.social_connections sc
    where sc.id = pp.connection_id
      and sc.workspace_id = p.workspace_id
      and sc.provider = pp.provider
  ) then pp.connection_id else null end,
  case p.state when 'ACTIVE' then 'ACTIVE' when 'PAUSED' then 'PAUSED' else 'DRAFT' end,
  case when p.approval_required then 'APPROVAL' else 'AUTOPILOT' end,
  case
    when p.approval_required then 'APPROVAL'
    when pp.provider = 'INSTAGRAM' then 'AUTOPILOT'
    else 'DRAFT'
  end,
  case
    when not p.approval_required and pp.provider <> 'INSTAGRAM'
      then 'Legacy Autopilot publishing is draft-only until this platform has a verified Campaign publisher.'
    else null
  end,
  array['IMAGE'],
  jsonb_build_object(
    'postsPerWeek', p.posts_per_week,
    'daysOfWeek', p.schedule_days,
    'localTimes', jsonb_build_array(to_char(p.default_post_time, 'HH24:MI')),
    'source', 'LEGACY_AUTOPILOT_PLAN'
  ),
  jsonb_build_object('source', 'LEGACY_AUTOPILOT_PLAN', 'planId', p.id),
  p.timezone
from public.autopilot_plans p
join public.autopilot_plan_platforms pp on pp.plan_id = p.id
where p.campaign_id is not null
on conflict (campaign_id, provider) do nothing;

update public.autopilot_content_sets s
set campaign_id = p.campaign_id
from public.autopilot_plans p
where p.id = s.plan_id
  and s.campaign_id is null;

update public.autopilot_content_variants v
set campaign_channel_id = linked.campaign_channel_id
from (
  select v2.id, c.id as campaign_channel_id
  from public.autopilot_content_variants v2
  join public.autopilot_content_sets s on s.id = v2.content_set_id
  join public.campaign_channels c
    on c.campaign_id = s.campaign_id and c.provider = v2.provider
) linked
where v.id = linked.id
  and v.campaign_channel_id is null;

update public.social_posts sp
set campaign_id = s.campaign_id,
    campaign_channel_id = v.campaign_channel_id
from public.autopilot_content_variants v
join public.autopilot_content_sets s on s.id = v.content_set_id
where sp.id = v.social_post_id
  and sp.campaign_id is null;

update public.autopilot_activity_events e
set campaign_id = p.campaign_id
from public.autopilot_plans p
where p.id = e.plan_id
  and e.campaign_id is null;

create index if not exists autopilot_sets_campaign_schedule_idx
  on public.autopilot_content_sets(campaign_id, scheduled_for)
  where campaign_id is not null;
create index if not exists autopilot_variants_campaign_channel_idx
  on public.autopilot_content_variants(campaign_channel_id)
  where campaign_channel_id is not null;
create index if not exists autopilot_activity_campaign_created_idx
  on public.autopilot_activity_events(campaign_id, created_at desc)
  where campaign_id is not null;
