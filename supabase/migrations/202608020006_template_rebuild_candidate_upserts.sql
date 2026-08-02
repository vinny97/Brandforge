-- Supabase PostgREST upserts require a non-partial unique constraint.
-- The initial partial unique indexes correctly allowed either reference_id or
-- cluster_id, but could not be targeted by `onConflict` from the admin script.
drop index if exists public.template_rebuild_candidates_reference_unique;
drop index if exists public.template_rebuild_candidates_cluster_unique;

alter table public.template_rebuild_candidates
  add constraint template_rebuild_candidates_reference_key unique (reference_id);

alter table public.template_rebuild_candidates
  add constraint template_rebuild_candidates_cluster_key unique (cluster_id);
