-- Post-payment onboarding steps: subscription → channels → mode → complete.
-- PREVIEW_READY / AWAITING_UPGRADE must not grant dashboard access (app layer).

alter type public.workspace_onboarding_state add value if not exists 'PROFILE_CONFIRMED';
alter type public.workspace_onboarding_state add value if not exists 'SUBSCRIPTION_ACTIVE';
alter type public.workspace_onboarding_state add value if not exists 'CHANNEL_SETUP';
alter type public.workspace_onboarding_state add value if not exists 'MODE_SETUP';
