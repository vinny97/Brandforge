-- Allow conversion-funnel event names without breaking older rows.
-- Original constraint was a closed enum that rejected newer names with 23514.

alter table public.onboarding_analytics_events
  drop constraint if exists onboarding_analytics_events_event_name_check;

alter table public.onboarding_analytics_events
  add constraint onboarding_analytics_events_event_name_check
  check (char_length(event_name) between 1 and 120);
