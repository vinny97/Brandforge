/**
 * Shared content-generation foundation.
 * Manual, Autopilot and Campaign modes are orchestration strategies on top of
 * this model — they do not own separate render pipelines.
 */

export const CONTENT_GENERATION_MODES = [
  "MANUAL",
  "AUTOPILOT",
  "CAMPAIGN",
] as const;
export type ContentGenerationMode = (typeof CONTENT_GENERATION_MODES)[number];

export const MEDIA_STRATEGIES = [
  "CUSTOMER_ASSET",
  "WEBSITE_ASSET",
  "TEMPLATE",
  "STOCK",
  "AI_GENERATED",
  "TYPOGRAPHY_ONLY",
] as const;
export type MediaStrategy = (typeof MEDIA_STRATEGIES)[number];

/** Explicit visual roles for concept → existing BrandForge asset library mapping. */
export const ASSET_ROLES = [
  "HERO_PRODUCT",
  "PRODUCT_CUTOUT",
  "APP_SCREENSHOT",
  "UI_SCREENSHOT",
  "LOGO",
  "CUSTOMER_PHOTO",
  "FOUNDER_PHOTO",
  "TEAM_PHOTO",
  "LOCATION_PHOTO",
  "LIFESTYLE_IMAGE",
  "BEFORE_IMAGE",
  "AFTER_IMAGE",
  "TESTIMONIAL",
  "PROOF_BADGE",
  "BACKGROUND_IMAGE",
  "SUPPORTING_IMAGE",
  "DECORATIVE_ELEMENT",
] as const;
export type AssetRole = (typeof ASSET_ROLES)[number];

export const CONCEPT_TYPES = [
  "CREATIVE",
  "TEMPLATE_PRIMARY",
  "TEMPLATE_ALTERNATIVE",
] as const;
export type ConceptType = (typeof CONCEPT_TYPES)[number];

export const CONCEPT_COST_CLASSES = ["LOW", "MEDIUM", "HIGH"] as const;
export type ConceptCostClass = (typeof CONCEPT_COST_CLASSES)[number];

export type ContentGenerationRequest = {
  id: string;
  workspaceId: string;
  brandId: string;
  mode: ContentGenerationMode;
  platform: string;
  format?: string;
  objective?: string;
  prompt?: string;
  campaignId?: string;
  campaignItemId?: string;
  executionSlotId?: string;
  productId?: string;
  serviceId?: string;
  offerId?: string;
  opportunityId?: string;
  creativePatternId?: string;
  requestedConceptCount: number;
  requestedRenderCount: number;
  approvalRequired: boolean;
  status:
    | "QUEUED"
    | "PLANNING"
    | "GENERATING_CONCEPTS"
    | "SCORING_CONCEPTS"
    | "RENDERING"
    | "QA"
    | "READY"
    | "FAILED";
  createdAt: string;
  updatedAt: string;
};

export type ModeCreativeBrief = {
  id?: string;
  brandId: string;
  mode: ContentGenerationMode;
  objective: string;
  platform: string;
  format: string;
  audience: string;
  productOrService?: string;
  productId?: string;
  serviceId?: string;
  offerId?: string;
  customerProblem?: string;
  desiredOutcome?: string;
  keyBenefit?: string;
  primaryBenefit?: string;
  supportingBenefits?: string[];
  proof?: string;
  offer?: string;
  callToAction?: string;
  topic: string;
  angle: string;
  creativePattern?: string;
  selectedPatternId?: string;
  campaignStage?: string;
  preferredAssetIds: string[];
  availableAssetIds?: string[];
  requiredAssetRoles?: AssetRole[];
  allowedMediaStrategies: MediaStrategy[];
  copyConstraints?: string[];
  visualConstraints?: string[];
  factualConstraints?: string[];
  campaignContext?: {
    campaignGoal: string;
    stage: string;
    previousMessage?: string;
    nextMessage?: string;
  };
  constraints: string[];
  /** User prompt for manual mode. */
  prompt?: string;
};

export type ConceptAssetAssignment = {
  conceptId: string;
  assetRole: AssetRole;
  assetId?: string;
  source: "CUSTOMER_UPLOAD" | "WEBSITE" | "GENERATED" | "STOCK" | "NONE";
  fitScore: number;
  required: boolean;
  assignmentStatus:
    | "ASSIGNED"
    | "MISSING"
    | "REQUIRES_GENERATION"
    | "OPTIONAL";
  fallbackApplied?: string;
};

export type TemplateCompatibilityResult = {
  conceptId: string;
  templateId: string;
  templateFamily?: string;
  formatCompatible: boolean;
  requiredSlotsSupported: boolean;
  copyFits: boolean;
  brandCompatible: boolean;
  assetCompatible: boolean;
  score: number;
  rejectionReasons: string[];
};

export type AiMediaRequest = {
  id: string;
  conceptId: string;
  brandId: string;
  mediaType: "IMAGE" | "BACKGROUND" | "SUPPORTING_VISUAL";
  visualBrief: string;
  brandConstraints: string[];
  subjectConstraints: string[];
  prohibitedElements: string[];
  estimatedCost?: number;
  creditCost?: number;
  status:
    | "PENDING"
    | "APPROVED"
    | "GENERATING"
    | "COMPLETED"
    | "FAILED"
    | "SKIPPED";
};

export type ContentConcept = {
  id: string;
  generationRequestId: string;
  creativeBriefId?: string;
  conceptType: ConceptType;
  title: string;
  hook: string;
  angle: string;
  keyMessage?: string;
  supportingMessages?: string[];
  summary: string;
  callToAction: string;
  narrativeStructure?: string[];
  visualDirection?: string;
  platform: string;
  format: string;
  mediaStrategy: MediaStrategy;
  templateFamily?: string;
  creativePatternId?: string;
  requiredAssetRoles: AssetRole[];
  assignedAssetIds?: string[];
  assetAssignments?: ConceptAssetAssignment[];
  templateCompatibility?: TemplateCompatibilityResult[];
  estimatedCostClass: ConceptCostClass;
  estimatedExternalCost?: number;
  brandFitScore: number;
  objectiveFitScore: number;
  originalityScore: number;
  assetFitScore: number;
  templateFitScore?: number;
  platformFitScore: number;
  campaignFitScore: number;
  noveltyScore: number;
  modeSpecificFitScore: number;
  costEfficiencyScore?: number;
  totalScore: number;
  /** Why this concept fits — customer-safe. */
  fitReasons: string[];
  rejectionReasons?: string[];
  status: "DRAFT" | "SCORED" | "RANKED" | "SELECTED" | "REJECTED" | "RENDERED";
  visualBrief: VisualBrief;
  createdAt: string;
};

export type VisualBrief = {
  conceptId: string;
  visualIdea: string;
  subject: string;
  composition: string;
  mood: string;
  environment?: string;
  customerAssetIds: string[];
  mediaStrategy: MediaStrategy;
  requiresAiGeneration: boolean;
  estimatedCost?: number;
};

export type ConceptScoreWeights = {
  brandFit: number;
  objectiveFit: number;
  originality: number;
  assetFit: number;
  templateFit: number;
  platformFit: number;
  novelty: number;
  modeSpecificFit: number;
  costEfficiency: number;
};

export const DEFAULT_CONCEPT_SCORE_WEIGHTS: ConceptScoreWeights = {
  brandFit: 0.18,
  objectiveFit: 0.18,
  originality: 0.14,
  assetFit: 0.14,
  templateFit: 0.1,
  platformFit: 0.1,
  novelty: 0.08,
  modeSpecificFit: 0.05,
  costEfficiency: 0.03,
};

export const CAMPAIGN_CONTENT_STAGES = [
  "AWARENESS",
  "PROBLEM",
  "EDUCATION",
  "INTRODUCTION",
  "FEATURE",
  "PROOF",
  "OFFER",
  "REMINDER",
  "FOLLOW_UP",
] as const;
export type CampaignContentStage = (typeof CAMPAIGN_CONTENT_STAGES)[number];

export type CampaignItemStrategy = {
  stage: CampaignContentStage;
  objective: string;
  keyMessage: string;
  audienceState: string;
  recommendedFormat: string;
  recommendedPatternIds: string[];
  requiredProof?: string;
};

export type CampaignVisualKit = {
  campaignId: string;
  primaryTemplateFamilies: string[];
  allowedAccentColours: string[];
  imageTreatment: string;
  typographyTreatment: string;
  recurringGraphicElement?: string;
  logoPlacement: string;
  variationRules: string[];
};

export type AutopilotApprovalMode =
  | "ALWAYS_REQUIRE_APPROVAL"
  | "APPROVE_NEW_PATTERNS"
  | "FULL_AUTOPILOT";

export type ConceptGenerationInput = {
  requestId: string;
  brief: ModeCreativeBrief;
  mode: ContentGenerationMode;
  conceptCount: number;
  recentTopics?: string[];
  recentHooks?: string[];
  approvedAssetCount?: number;
  websiteAssetCount?: number;
  aiMediaAllowed?: boolean;
  /** Lightweight asset inventory for slot assignment (no second library). */
  availableAssets?: Array<{
    id: string;
    source?: string;
    type?: string;
    subjectTags?: string[];
    isPreferred?: boolean;
  }>;
};

export type ConceptSelectionResult = {
  generationRequestId: string;
  selectedConceptId: string;
  rankedConceptIds: string[];
  selectionReasons: string[];
  rejectedReasonsByConcept: Record<string, string[]>;
  concepts: ContentConcept[];
  selected: ContentConcept;
  rejected: ContentConcept[];
  selectionReason: string;
  selectedAt: string;
};

export type ConceptVariationType =
  | "HOOK"
  | "CTA"
  | "COPY_LENGTH"
  | "TEMPLATE"
  | "ASSET"
  | "FORMAT"
  | "ANGLE";

export type ConceptVariationRequest = {
  sourceConceptId: string;
  variationType: ConceptVariationType;
  preserve?: string[];
  changeInstructions?: string[];
};

export type CreativeGenerationUsage = {
  generationRequestId: string;
  mode: ContentGenerationMode;
  conceptCount: number;
  renderedCount: number;
  templateRenderCount: number;
  aiMediaGenerationCount: number;
  estimatedInternalCost?: number;
  creditsCharged?: number;
};
