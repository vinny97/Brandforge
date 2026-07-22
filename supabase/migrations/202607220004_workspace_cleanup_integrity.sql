alter table public.creative_versions
  drop constraint if exists creative_versions_source_image_asset_id_fkey,
  drop constraint if exists creative_versions_final_asset_id_fkey;

alter table public.creative_versions
  add constraint creative_versions_source_image_asset_id_fkey
    foreign key (source_image_asset_id) references public.assets(id) on delete set null,
  add constraint creative_versions_final_asset_id_fkey
    foreign key (final_asset_id) references public.assets(id) on delete set null;

comment on constraint creative_versions_source_image_asset_id_fkey on public.creative_versions
  is 'Allows workspace and asset lifecycle cleanup without leaving a restrictive cascade cycle.';
comment on constraint creative_versions_final_asset_id_fkey on public.creative_versions
  is 'Allows workspace and asset lifecycle cleanup without leaving a restrictive cascade cycle.';
