export function isBrandKnowledgeV2Enabled() {
  return process.env.FEATURE_BRAND_KNOWLEDGE_V2 === "true";
}

export function isWebsiteIntelligenceV1Enabled() {
  return process.env.FEATURE_WEBSITE_INTELLIGENCE_V1 === "true";
}

export function isPostRegistrationOnboardingEnabled() {
  return process.env.FEATURE_POST_REGISTRATION_ONBOARDING === "true";
}

export function isFirecrawlBusinessScanEnabled() {
  return process.env.FEATURE_FIRECRAWL_BUSINESS_SCAN === "true";
}

export function isFastDeepBusinessScanEnabled() {
  return process.env.FEATURE_FAST_DEEP_BUSINESS_SCAN === "true";
}

export function isOnboardingVisualScanEnabled() {
  return process.env.FEATURE_ONBOARDING_VISUAL_SCAN === "true";
}

export function isOnboardingSourceConfirmationEnabled() {
  return process.env.FEATURE_ONBOARDING_SOURCE_CONFIRMATION === "true";
}

export function isFirecrawlAdminBenchmarkEnabled() {
  return process.env.FEATURE_FIRECRAWL_ADMIN_BENCHMARK === "true";
}

export function isContextHubEnabled() {
  return process.env.FEATURE_CONTEXT_HUB === "true";
}

export function isOpportunityEngineV1Enabled() {
  return process.env.FEATURE_OPPORTUNITY_ENGINE_V1 === "true";
}

/**
 * Keeps the new Campaign domain isolated while the legacy campaign flow
 * remains the default experience.
 */
export function isUnifiedCampaignsDomainEnabled() {
  return process.env.FEATURE_UNIFIED_CAMPAIGNS_DOMAIN === "true";
}

/** Enables the asset-first manual Image flow without changing legacy creation by default. */
export function isTemplateImagePipelineV1Enabled() {
  return process.env.FEATURE_TEMPLATE_IMAGE_PIPELINE_V1 === "true";
}

export function isAdminTestingCentreEnabled() {
  return process.env.FEATURE_ADMIN_TESTING_CENTRE === "true";
}

export function isInternalTestWorkspacesEnabled() {
  return process.env.FEATURE_INTERNAL_TEST_WORKSPACES === "true";
}

export function isCreativeTestComparisonEnabled() {
  return process.env.FEATURE_CREATIVE_TEST_COMPARISON === "true";
}

/** Enables the global Quick Create shell while preserving the legacy route. */
export function isQuickCreateModalEnabled() {
  return process.env.FEATURE_QUICK_CREATE_MODAL === "true";
}

/** Enables approved-media browsing and upload inside Quick Create. */
export function isQuickCreateInlineMediaEnabled() {
  return (
    isQuickCreateModalEnabled() &&
    process.env.FEATURE_QUICK_CREATE_INLINE_MEDIA === "true"
  );
}

/** Enables the real no-charge planning and proposal phase. */
export function isQuickCreateProposalEnabled() {
  return (
    isQuickCreateModalEnabled() &&
    process.env.FEATURE_QUICK_CREATE_PROPOSAL === "true"
  );
}

/** Enables confirmed generation, progress polling and in-modal results. */
export function isQuickCreateResultsEnabled() {
  return (
    isQuickCreateProposalEnabled() &&
    process.env.FEATURE_QUICK_CREATE_RESULTS === "true"
  );
}

/** Enables structured, policy-checked revisions from the Quick Create result. */
export function isQuickCreateFollowUpEnabled() {
  return (
    isQuickCreateResultsEnabled() &&
    process.env.FEATURE_QUICK_CREATE_FOLLOW_UP === "true"
  );
}
