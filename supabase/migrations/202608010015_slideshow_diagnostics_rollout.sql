alter table public.workspace_settings
  add column if not exists slideshow_test_controls jsonb not null default '{}'::jsonb;

alter table public.workspace_settings
  drop constraint if exists workspace_settings_slideshow_test_controls_check,
  add constraint workspace_settings_slideshow_test_controls_check
    check (jsonb_typeof(slideshow_test_controls) = 'object');

create index if not exists usage_events_slideshow_metrics_idx
  on public.usage_events(workspace_id, event_type, created_at desc)
  where event_type like 'slideshow.%';

comment on column public.workspace_settings.slideshow_test_controls is
  'Internal-only resolver simulation controls. Customer workspaces retain an empty object.';
