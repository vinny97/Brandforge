export type ClaimedGenerationJob = {
  id: string;
  project_id: string | null;
  job_type: string;
  idempotency_key: string;
  input_payload: unknown;
  workspace_id?: string | null;
  status?: string | null;
};

export const GENERATION_JOB_TYPES = [
  "GPU_GENERATION",
  "CREATIVE_PLANNING",
  "WEBSITE_ANALYSIS",
  "BUSINESS_FAST_SCAN",
  "BUSINESS_PROFILE_SYNTHESIS",
  "BUSINESS_DEEP_SCAN",
  "RIVERFLOW_IMAGE_GENERATION",
  "COLLECT_META_ADS",
  "ANALYZE_DISCOVERED_CREATIVE",
  "FILTER_CREATIVE_ELIGIBILITY",
  "PROPOSE_CREATIVE_PATTERN",
  "MATCH_PATTERNS_TO_BRAND",
] as const;

export type GenerationJobType = (typeof GENERATION_JOB_TYPES)[number];
