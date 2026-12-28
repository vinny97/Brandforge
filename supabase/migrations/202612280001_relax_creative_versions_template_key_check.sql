-- Allow any non-empty template_key on creative_versions (e.g. autopilot_reel,
-- playwright editorial layouts, ai-reference-recreate) instead of the legacy
-- 3-value list.
ALTER TABLE public.creative_versions
  DROP CONSTRAINT IF EXISTS creative_versions_template_key_check;

ALTER TABLE public.creative_versions
  ADD CONSTRAINT creative_versions_template_key_check
  CHECK (length(trim(template_key)) > 0);
