alter type public.social_provider add value if not exists 'TWITTER';
alter type public.social_provider add value if not exists 'YOUTUBE';

comment on type public.social_provider is
  'Social platforms that BrandForge can connect per workspace.';
