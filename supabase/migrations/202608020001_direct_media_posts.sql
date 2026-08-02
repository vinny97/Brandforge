-- First-class customer-uploaded video assets used by direct social posts.
alter type public.asset_type add value if not exists 'UPLOADED_VIDEO';

comment on table public.social_posts is
  'Operational social posts, including BrandForge creatives and customer-uploaded direct media.';
