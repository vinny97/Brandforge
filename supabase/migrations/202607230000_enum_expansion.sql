-- Enum additions must commit before later migrations use the new values.
alter type public.workspace_role add value if not exists 'REVIEWER';
alter type public.output_format add value if not exists 'LINKEDIN_SQUARE';
alter type public.output_format add value if not exists 'FACEBOOK_LANDSCAPE';
alter type public.asset_type add value if not exists 'PERSON';
alter type public.asset_type add value if not exists 'TEAM';
alter type public.asset_type add value if not exists 'LIFESTYLE';
alter type public.asset_type add value if not exists 'LOCATION';
alter type public.asset_type add value if not exists 'WORK';
alter type public.asset_type add value if not exists 'TESTIMONIAL';
alter type public.asset_type add value if not exists 'SCREENSHOT';
alter type public.asset_type add value if not exists 'VIDEO';
alter type public.asset_type add value if not exists 'AUDIO';
alter type public.asset_type add value if not exists 'DOCUMENT';
