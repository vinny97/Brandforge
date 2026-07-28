-- Scheduling priority and query support for recurring Campaign execution slots.

alter table public.campaigns
  add column if not exists scheduling_priority smallint not null default 0
    check (scheduling_priority between -100 and 100);

alter table public.campaign_execution_slots
  add column if not exists connection_id uuid references public.social_connections(id) on delete set null,
  add column if not exists local_schedule_date date;

create or replace function public.set_campaign_execution_slot_schedule_scope()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  channel_connection_id uuid;
  channel_timezone text;
begin
  select connection_id, timezone
  into channel_connection_id, channel_timezone
  from public.campaign_channels
  where id = new.campaign_channel_id;

  if new.connection_id is null then
    new.connection_id := channel_connection_id;
  end if;
  if tg_op = 'INSERT'
    or new.scheduled_for is distinct from old.scheduled_for
    or new.campaign_channel_id is distinct from old.campaign_channel_id
    or new.connection_id is distinct from old.connection_id then
    new.local_schedule_date :=
      (new.scheduled_for at time zone coalesce(channel_timezone, 'UTC'))::date;
  end if;
  return new;
end;
$$;

drop trigger if exists campaign_execution_slots_set_schedule_scope
  on public.campaign_execution_slots;
create trigger campaign_execution_slots_set_schedule_scope
before insert or update of scheduled_for, campaign_channel_id, connection_id
on public.campaign_execution_slots
for each row execute function public.set_campaign_execution_slot_schedule_scope();

update public.campaign_execution_slots slot
set
  connection_id = channel.connection_id,
  local_schedule_date = (slot.scheduled_for at time zone coalesce(channel.timezone, 'UTC'))::date
from public.campaign_channels channel
where channel.id = slot.campaign_channel_id
  and (slot.connection_id is null or slot.local_schedule_date is null);

create index if not exists campaigns_active_priority_idx
  on public.campaigns(workspace_id, scheduling_priority desc, updated_at asc)
  where status = 'ACTIVE';

create index if not exists campaign_execution_slots_channel_future_idx
  on public.campaign_execution_slots(campaign_channel_id, scheduled_for)
  where status not in ('CANCELLED', 'SKIPPED');

create unique index if not exists campaign_execution_slots_connection_day_idx
  on public.campaign_execution_slots(connection_id, local_schedule_date)
  where connection_id is not null
    and local_schedule_date is not null
    and status not in ('SKIPPED', 'CANCELLED', 'FAILED');
