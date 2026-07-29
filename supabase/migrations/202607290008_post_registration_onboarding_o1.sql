-- O1: explicit onboarding queue states. Kept separate so later migration may
-- safely use the new enum values after this transaction has committed.
alter type public.workspace_onboarding_state add value if not exists 'BASIC_DETAILS_REQUIRED';
alter type public.workspace_onboarding_state add value if not exists 'FAST_SCAN_QUEUED';
alter type public.workspace_onboarding_state add value if not exists 'DEEP_SCAN_QUEUED';
