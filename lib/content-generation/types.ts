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
  brandId: string;
  mode: ContentGenerationMode;
  objective: string;
  platform: string;
  format: string;
  audience: string;
  productOrService?: string;
  customerProblem?: string;
  desiredOutcome?: string;
  keyBenefit?: string;
  proof?: string;
  offer?: string;
  callToAction?: string;
  topic: string;
  angle: string;
  creativePattern?: string;
  preferredAssetIds: string[];
  allowedMediaStrategies: MediaStrategy[];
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

export type ContentConcept = {
  id: string;
  generationRequestId: string;
  title: string;
  hook: string;
  angle: string;
  summary: string;
  callToAction: string;
  platform: string;
  format: string;
  mediaStrategy: MediaStrategy;
  templateFamily?: string;
  creativePatternId?: string;
  requiredAssetRoles: string[];
  estimatedCostClass: ConceptCostClass;
  brandFitScore: number;
  objectiveFitScore: number;
  originalityScore: number;
  assetFitScore: number;
  platformFitScore: number;
  campaignFitScore: number;
  noveltyScore: number;
  modeSpecificFitScore: number;
  totalScore: number;
  /** Why this concept fits — customer-safe. */
  fitReasons: string[];
  status: "DRAFT" | "RANKED" | "SELECTED" | "REJECTED" | "RENDERED";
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
  platformFit: number;
  novelty: number;
  modeSpecificFit: number;
};

export const DEFAULT_CONCEPT_SCORE_WEIGHTS: ConceptScoreWeights = {
  brandFit: 0.2,
  objectiveFit: 0.2,
  originality: 0.15,
  assetFit: 0.15,
  platformFit: 0.1,
  novelty: 0.1,
  modeSpecificFit: 0.1,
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
};

export type ConceptSelectionResult = {
  concepts: ContentConcept[];
  selected: ContentConcept;
  rejected: ContentConcept[];
  selectionReason: string;
};
