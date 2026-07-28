-- Persist planning-only preview details separately from final generated media.

alter table public.campaign_items
  add column if not exists preview_scheduled_for timestamptz,
  add column if not exists preview_metadata jsonb not null default '{}'::jsonb
    check (jsonb_typeof(preview_metadata) = 'object');

create index if not exists campaign_items_preview_schedule_idx
  on public.campaign_items(campaign_id, preview_scheduled_for)
  where preview_scheduled_for is not null;
