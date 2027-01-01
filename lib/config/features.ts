export function isAutopilotEnabled() {
  return process.env.FEATURE_AUTOPILOT !== "false";
}

export function isBrandKnowledgeV2Enabled() {
  return process.env.FEATURE_BRAND_KNOWLEDGE_V2 === "true";
}

export function isWebsiteIntelligenceV1Enabled() {
  return process.env.FEATURE_WEBSITE_INTELLIGENCE_V1 === "true";
}

export function isPostRegistrationOnboardingEnabled() {
  return process.env.FEATURE_POST_REGISTRATION_ONBOARDING === "true";
}

/** Enables the pre-launch, allowlisted no-payment test account path. */
export function isFreeTestAccountEnabled() {
  return process.env.FEATURE_FREE_TEST_ACCOUNT === "true";
}

export function canUseFreeTestAccount(email?: string | null) {
  if (!isFreeTestAccountEnabled() || !email) return false;
  const allowedEmails = new Set(
    (process.env.FREE_TEST_ACCOUNT_ALLOWED_EMAILS ?? "")
      .split(",")
      .map((value) => value.trim().toLowerCase())
      .filter(Boolean),
  );
  return allowedEmails.has(email.trim().toLowerCase());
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

/** Opt-in analysis of a public Instagram profile's recent posts. */
export function isOnboardingInstagramAnalysisEnabled() {
  return process.env.FEATURE_ONBOARDING_INSTAGRAM_ANALYSIS === "true";
}

/**
 * Enables the Instaloader Instagram harvest pipeline: daily sync of tracked
 * profiles, onboarding download of the last 12 posts, vision style analysis
 * of the last 5 posts, and workspace-scoped derived templates.
 */
export function isInstagramHarvestEnabled() {
  return process.env.FEATURE_INSTAGRAM_HARVEST === "true";
}

/** Releases quick-scan content previews independently from legacy onboarding. */
export function isOnboardingPreviewPostsEnabled() {
  return process.env.FEATURE_ONBOARDING_PREVIEW_POSTS_V1 === "true";
}

export function isOnboardingProgressiveResultsEnabled() {
  return process.env.FEATURE_ONBOARDING_PROGRESSIVE_RESULTS_V1 === "true";
}

export function isOnboardingLockedContentEnabled() {
  return process.env.FEATURE_ONBOARDING_LOCKED_CONTENT_V1 === "true";
}

export function isVisualFingerprintEnabled() {
  return process.env.FEATURE_VISUAL_FINGERPRINT_V1 === "true";
}

export function isPreviewPostRankingEnabled() {
  return process.env.FEATURE_PREVIEW_POST_RANKING_V1 === "true";
}

export function isDeepScanAfterPreviewEnabled() {
  return process.env.FEATURE_DEEP_SCAN_AFTER_PREVIEW_V1 === "true";
}

export function isOnboardingSwipeFeedEnabled() {
  return process.env.FEATURE_ONBOARDING_SWIPE_FEED_V1 === "true";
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
 * Injects backend business intelligence (seasonal, sports, weather, learning)
 * into Autopilot generation prompts and onboarding preview concepts.
 * Independent of FEATURE_CONTEXT_HUB so date-driven seasonal angles work
 * before live signal providers are enabled.
 */
export function isContentSeasonalIntelligenceEnabled() {
  return process.env.FEATURE_CONTENT_SEASONAL_V1 === "true";
}

/**
 * Unified social inbox v1: Instagram + Facebook comments and direct messages.
 * Off by default until the deployment enables it.
 */
export function isInboxEnabled() {
  return process.env.FEATURE_INBOX_V1 === "true";
}

/** The customer surface stays separately gated from the underlying services. */
export function isBusinessIntelligenceMvpEnabled() {
  return process.env.FEATURE_BUSINESS_INTELLIGENCE_MVP === "true";
}

export function businessIntelligenceRollout() {
  return process.env.BUSINESS_INTELLIGENCE_ROLLOUT ?? "off";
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

/**
 * Browser-rendered compositions are the safe default for unattended posts.
 * They carry their own web fonts and verify them in-browser, unlike the
 * legacy server SVG renderer which depends on fonts installed on a worker.
 * Set this explicitly to `false` only as an emergency rollback.
 */
export function isLayeredHtmlRendererEnabled() {
  return process.env.FEATURE_LAYERED_HTML_RENDERER_V1 !== "false";
}

/**
 * Runs the persisted format-and-evidence strategy in shadow mode. Rendering is
 * intentionally unchanged until the production source resolver is enabled.
 */
export function isCreativeStrategyPipelineEnabled() {
  return process.env.CREATIVE_STRATEGY_PIPELINE_ENABLED === "true";
}

/** Imejis is opt-in while launch layouts are created and fixture-qualified. */
export function isImejisRendererEnabled() {
  return process.env.IMEJIS_RENDERER_ENABLED === "true";
}

/** Riverflow's V1 organic visual route, separately kill-switchable. */
export function isAiCreativeEnabled() {
  return process.env.AI_CREATIVE_ENABLED === "true";
}

/**
 * Routes Autopilot batch supporting visuals to the Modal GPU fleet instead of
 * the hosted API chain (GPU policy: batch work runs on our own GPUs). Opt-in;
 * the planner keeps its current no-AI-visuals instruction whenever the flag
 * is off or the GPU fleet is not configured.
 */
export function isAutopilotGpuVisualsEnabled() {
  return process.env.AUTOPILOT_GPU_VISUALS_V1 === "true";
}

/** Routes production source choice through the shared scored resolver. */
export function isCreativeSourceResolverProductionEnabled() {
  return process.env.CREATIVE_SOURCE_RESOLVER_PRODUCTION_ENABLED === "true";
}

export function isCreativeSourceAuditEnabled() {
  return process.env.CREATIVE_SOURCE_AUDIT_ENABLED === "true";
}

export function isCreativePlanVarietyEnabled() {
  return process.env.CREATIVE_PLAN_VARIETY_ENABLED === "true";
}

export function isCreativeHistoryEnabled() {
  return process.env.CREATIVE_HISTORY_ENABLED === "true";
}

export function isSlideshowVisualPreferencesEnabled() {
  return process.env.SLIDESHOW_VISUAL_PREFERENCES_ENABLED !== "false";
}

export function isSlideshowPerPostVisualOverrideEnabled() {
  return (
    isSlideshowVisualPreferencesEnabled() &&
    process.env.SLIDESHOW_PER_POST_VISUAL_OVERRIDE_ENABLED !== "false"
  );
}

export function isFirecrawlAssetDiscoveryEnabled() {
  return process.env.FIRECRAWL_ASSET_DISCOVERY_ENABLED !== "false";
}

/** Shared multi-concept generation foundation for Manual / Autopilot / Campaign. */
export function isContentConceptScoringEnabled() {
  return process.env.CONTENT_CONCEPT_SCORING_V1 === "true";
}

export function isManualConceptGenerationEnabled() {
  return (
    isContentConceptScoringEnabled() ||
    process.env.MANUAL_CONCEPT_GENERATION_V1 === "true"
  );
}

export function isManualCompareThreeConceptsEnabled() {
  return (
    isManualConceptGenerationEnabled() &&
    process.env.MANUAL_COMPARE_THREE_CONCEPTS_V1 !== "false"
  );
}

export function isAutopilotMultiConceptSelectionEnabled() {
  return (
    isContentConceptScoringEnabled() ||
    process.env.AUTOPILOT_MULTI_CONCEPT_SELECTION_V1 === "true"
  );
}

export function isCampaignSequenceStrategyEnabled() {
  return (
    isContentConceptScoringEnabled() ||
    process.env.CAMPAIGN_SEQUENCE_STRATEGY_V1 === "true"
  );
}

export function isDeferredAiMediaGenerationEnabled() {
  return process.env.DEFERRED_AI_MEDIA_GENERATION_V1 !== "false";
}

export function isCampaignVisualKitEnabled() {
  return process.env.CAMPAIGN_VISUAL_KIT_V1 === "true";
}

/** Adsumo-inspired shared concept layer (not a fourth generation mode). */
export function isCreativeBriefV1Enabled() {
  return (
    isContentConceptScoringEnabled() || process.env.CREATIVE_BRIEF_V1 === "true"
  );
}

export function isMultiConceptGenerationEnabled() {
  return (
    isContentConceptScoringEnabled() ||
    process.env.MULTI_CONCEPT_GENERATION_V1 === "true"
  );
}

export function isExplicitAssetSlotsEnabled() {
  return process.env.EXPLICIT_ASSET_SLOTS_V1 !== "false";
}

export function isConceptPreviewCardsEnabled() {
  return process.env.CONCEPT_PREVIEW_CARDS_V1 === "true";
}

export function isControlledConceptVariationsEnabled() {
  return process.env.CONTROLLED_CONCEPT_VARIATIONS_V1 === "true";
}

export function isCreativePatternRemixingEnabled() {
  return process.env.CREATIVE_PATTERN_REMIXING_V1 === "true";
}

export function isWebsiteAssetApprovalEnabled() {
  return process.env.WEBSITE_ASSET_APPROVAL_ENABLED === "true";
}

/**
 * Conversion-focused onboarding: pre-signup domain scan, quality-gated
 * three premium posts, planned concepts, progressive strategy session.
 *
 * This is deliberately opt-in. A website scan being enabled must never expose
 * an experimental customer journey by accident.
 */
export function isConversionOnboardingV1Enabled() {
  return process.env.FEATURE_CONVERSION_ONBOARDING_V1 === "true";
}

/**
 * Enables the full conversion onboarding journey (Intelligence → Photos →
 * Preferences → Free Preview → Subscribe) whenever FEATURE_CONVERSION_ONBOARDING_V1
 * is enabled. If CONVERSION_ONBOARDING_WORKSPACE_ALLOWLIST is also set, rollout
 * is restricted to those workspace IDs.
 */
export function isConversionOnboardingEnabledForWorkspace(
  workspaceId?: string | null,
) {
  if (!isConversionOnboardingV1Enabled()) return false;
  if (!workspaceId) return false;
  const allowlist = (
    process.env.CONVERSION_ONBOARDING_WORKSPACE_ALLOWLIST ?? ""
  )
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  if (!allowlist.length) return true;
  return allowlist.includes(workspaceId);
}

/** Enables the reviewable business-model proposal layer. */
export function isAdaptiveContentIntelligenceEnabled() {
  return process.env.ADAPTIVE_CONTENT_INTELLIGENCE === "true";
}

export function isBusinessModelClassificationEnabled() {
  return (
    isAdaptiveContentIntelligenceEnabled() &&
    process.env.BUSINESS_MODEL_CLASSIFICATION === "true"
  );
}

/**
 * Enables evidence-first website visual selection. This remains opt-in while
 * existing workspaces are migrated, so a scan can never silently change a
 * customer's approved media library.
 */
export function isAdaptiveVisualSelectionEnabled() {
  return (
    isAdaptiveContentIntelligenceEnabled() &&
    process.env.ADAPTIVE_VISUAL_SELECTION === "true"
  );
}

/** Enables model-aware content pillars and format priorities. */
export function isStrategyPackEngineEnabled() {
  return (
    isAdaptiveContentIntelligenceEnabled() &&
    process.env.STRATEGY_PACK_ENGINE === "true"
  );
}

/** Adds customer-confirmed business-model fit to existing opportunity ranking. */
export function isAdaptiveOpportunitiesEnabled() {
  return (
    isAdaptiveContentIntelligenceEnabled() &&
    process.env.ADAPTIVE_OPPORTUNITIES === "true"
  );
}

/** Prefills onboarding only from reviewable classification evidence. */
export function isAdaptiveOnboardingEnabled() {
  return (
    isAdaptiveContentIntelligenceEnabled() &&
    process.env.ADAPTIVE_ONBOARDING === "true"
  );
}

/** Adds a conservative approval policy to new adaptive Autopilot plans. */
export function isAdaptiveAutopilotPolicyEnabled() {
  return (
    isAdaptiveContentIntelligenceEnabled() &&
    process.env.ADAPTIVE_AUTOPILOT_POLICY === "true"
  );
}

/** Lets repeated customer-reported post outcomes inform future recommendations. */
export function isAdaptiveOutcomeFeedbackEnabled() {
  return (
    isAdaptiveContentIntelligenceEnabled() &&
    process.env.ADAPTIVE_OUTCOME_FEEDBACK === "true"
  );
}

export function isAssetVariationsEnabled() {
  return process.env.ASSET_VARIATIONS_ENABLED === "true";
}

export function isLicensedStockImagesEnabled() {
  return process.env.LICENSED_STOCK_IMAGES_ENABLED === "true";
}

/** Enables Instagram inspiration sources and pattern-backed generation. */
export function isCreativeIntelligenceEnabled() {
  return process.env.FEATURE_CREATIVE_INTELLIGENCE === "true";
}

/** Firecrawl search → filter → AI rank competitor discovery. */
export function isFirecrawlCompetitorDiscoveryEnabled() {
  return process.env.FIRECRAWL_COMPETITOR_DISCOVERY_ENABLED === "true";
}

/** Customer-site Firecrawl /monitor (post-enrichment page watch). */
export function isFirecrawlWebsiteMonitorEnabled() {
  return process.env.FEATURE_FIRECRAWL_WEBSITE_MONITOR === "true";
}

/** External web-scale search monitors → Opportunity Engine (Phase 6). */
export function isFirecrawlExternalMonitorEnabled() {
  return process.env.FEATURE_FIRECRAWL_EXTERNAL_MONITOR === "true";
}

/**
 * API key for competitor discovery only (search + shortlist scrape).
 * Prefer FIRECRAWL_API_KEY_2 so scan and competitor credit pools stay separate.
 */
export function getFirecrawlCompetitorApiKey(): string | undefined {
  const dedicated = process.env.FIRECRAWL_API_KEY_2?.trim();
  if (dedicated) return dedicated;
  const shared = process.env.FIRECRAWL_API_KEY?.trim();
  return shared || undefined;
}

export function getCompetitorDiscoveryLimit() {
  const value = Number(process.env.COMPETITOR_DISCOVERY_LIMIT ?? "12");
  if (!Number.isFinite(value)) return 12;
  return Math.min(20, Math.max(5, Math.floor(value)));
}

export function getCompetitorShortlistLimit() {
  const value = Number(process.env.COMPETITOR_SHORTLIST_LIMIT ?? "5");
  if (!Number.isFinite(value)) return 5;
  return Math.min(10, Math.max(2, Math.floor(value)));
}

export function getCompetitorMinRelevanceScore() {
  const value = Number(process.env.COMPETITOR_MIN_RELEVANCE_SCORE ?? "0.55");
  if (!Number.isFinite(value)) return 0.55;
  return Math.min(1, Math.max(0, value));
}

export function isCompetitorAiFallbackEnabled() {
  return process.env.COMPETITOR_AI_FALLBACK_ENABLED !== "false";
}

export function isAiSupportingImagesEnabled() {
  return process.env.AI_SUPPORTING_IMAGES_ENABLED === "true";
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

/** Enables the server-gated structured creative editor route. */
export function isCreativeEditorEnabled() {
  return process.env.FEATURE_CREATIVE_EDITOR === "true";
}

/** Exposed server-side so hidden controls cannot be enabled by clients. */
export function isCreativeEditorDirectManipulationEnabled() {
  return (
    isCreativeEditorEnabled() &&
    process.env.FEATURE_CREATIVE_EDITOR_DIRECT_MANIPULATION !== "false"
  );
}

/** Enables working-draft autosave inside the creative editor. */
export function isCreativeEditorAutosaveEnabled() {
  return (
    isCreativeEditorEnabled() &&
    process.env.FEATURE_CREATIVE_EDITOR_AUTOSAVE !== "false"
  );
}

/** Enables deterministic PNG/version saves from the creative editor. */
export function isCreativeEditorSaveEnabled() {
  return (
    isCreativeEditorEnabled() &&
    process.env.FEATURE_CREATIVE_EDITOR_SAVE !== "false"
  );
}

/** Enables local + cheap text-LLM structured chat edits (no image-gen cost). */
export function isCreativeEditorAiChatEnabled() {
  return (
    isCreativeEditorEnabled() &&
    process.env.FEATURE_CREATIVE_EDITOR_AI_CHAT !== "false"
  );
}

/** Paid pixel-inpainting remains opt-in so image-gen costs stay gated. */
export function isCreativeEditorLocalizedImageEditEnabled() {
  return process.env.FEATURE_CREATIVE_EDITOR_LOCALIZED_IMAGE_EDIT === "true";
}

/** Enables saved version history inside the creative editor. */
export function isCreativeEditorVersionHistoryEnabled() {
  return (
    isCreativeEditorEnabled() &&
    process.env.FEATURE_CREATIVE_EDITOR_VERSION_HISTORY !== "false"
  );
}

/** Enables editor entry points across Projects, Library, Campaigns, and Calendar. */
export function isCreativeEditorProductIntegrationEnabled() {
  return (
    isCreativeEditorEnabled() &&
    process.env.FEATURE_CREATIVE_EDITOR_PRODUCT_INTEGRATION !== "false"
  );
}

/** Reserved for E9. */
export function isCreativeEditorAdminTestingEnabled() {
  return process.env.FEATURE_CREATIVE_EDITOR_ADMIN_TESTING === "true";
}

/** Enables the global Quick Create shell while preserving the legacy route. */
export function isQuickCreateModalEnabled() {
  return process.env.FEATURE_QUICK_CREATE_MODAL !== "false";
}

/** Enables approved-media browsing and upload inside Quick Create. */
export function isQuickCreateInlineMediaEnabled() {
  return (
    isQuickCreateModalEnabled() &&
    process.env.FEATURE_QUICK_CREATE_INLINE_MEDIA !== "false"
  );
}

/** Enables the real no-charge planning and proposal phase. */
export function isQuickCreateProposalEnabled() {
  return (
    isQuickCreateModalEnabled() &&
    process.env.FEATURE_QUICK_CREATE_PROPOSAL !== "false"
  );
}

/** Enables confirmed generation, progress polling and in-modal results. */
export function isQuickCreateResultsEnabled() {
  return (
    isQuickCreateProposalEnabled() &&
    process.env.FEATURE_QUICK_CREATE_RESULTS !== "false"
  );
}

/** Enables structured, policy-checked revisions from the Quick Create result. */
export function isQuickCreateFollowUpEnabled() {
  return (
    isQuickCreateResultsEnabled() &&
    process.env.FEATURE_QUICK_CREATE_FOLLOW_UP !== "false"
  );
}
