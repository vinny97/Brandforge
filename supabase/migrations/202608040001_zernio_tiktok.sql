-- Zernio is the TikTok connection/publishing provider when a TikTok app is
-- not available. One Zernio profile is stored per BrandForge workspace.

alter table public.workspace_settings
  add column if not exists zernio_profile_id text;

comment on column public.workspace_settings.zernio_profile_id is
  'Zernio multi-tenant profile id used for TikTok OAuth and publishing.';
