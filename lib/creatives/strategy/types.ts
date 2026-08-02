import type { OutputFormat } from "@/lib/domain/types";

export const CREATIVE_FORMATS = [
  "asset_led",
  "product_screenshot",
  "website_capture",
  "screenshot_walkthrough",
  "comparison",
  "before_after",
  "checklist",
  "process",
  "data_visual",
  "quote_proof",
  "carousel_story",
  "ai_supporting_visual",
  "typography",
  "text_only",
] as const;
export type CreativeFormat = (typeof CREATIVE_FORMATS)[number];

export const CONTENT_GOALS = [
  "educate",
  "demonstrate",
  "build_trust",
  "announce",
  "convert",
  "entertain",
  "engage",
] as const;
export type ContentGoal = (typeof CONTENT_GOALS)[number];

export const PREFERRED_ASSET_TYPES = [
  "product_photo",
  "founder_photo",
  "team_photo",
  "location_photo",
  "packaging_photo",
  "app_screenshot",
  "website_capture",
  "logo",
  "icon",
  "illustration",
  "customer_asset",
] as const;
export type PreferredAssetType = (typeof PREFERRED_ASSET_TYPES)[number];

export const EVIDENCE_TYPES = [
  "product_interface",
  "product_feature",
  "customer_quote",
  "customer_identity",
  "statistic",
  "business_result",
  "price",
  "offer",
  "date",
  "event",
  "location",
] as const;
export type EvidenceType = (typeof EVIDENCE_TYPES)[number];

export type AvailableAssetSummary = {
  totalApprovedAssets: number;
  byType: Record<string, number>;
  strongCandidates: Array<{
    id: string;
    type: string;
    description: string;
    width: number;
    height: number;
    qualityScore: number;
    relevanceTags: string[];
    recentUsageCount: number;
  }>;
};

export type AiVisualPolicy = {
  mode:
    | "disabled"
    | "supporting_visuals_only"
    | "allowed_with_review"
    | "autopilot_allowed";
  supportingVisualsEnabled: boolean;
  autopilotAllowed: boolean;
};

export type CreativeStrategyInput = {
  workspaceId: string;
  brandId: string;
  projectId?: string;
  campaignId?: string | null;
  platform: "INSTAGRAM" | "FACEBOOK" | "TIKTOK" | "LINKEDIN" | "X";
  outputFormat: OutputFormat;
  objective: string;
  audience: string;
  offer?: string;
  instructions?: string;
  brand: {
    name: string;
    industry?: string | null;
    description?: string | null;
    visualStyle?: string | null;
  };
  /** Confirmed classifications guide format choice without replacing evidence. */
  businessClassification?: {
    businessModel: string;
    industry: string | null;
    characteristics: string[];
    customerConfirmed: boolean;
  } | null;
  strategyPack?: {
    id: string;
    contentPillars: string[];
    formatPriorities: CreativeFormat[];
    guidance: string;
  } | null;
  evidenceSummary?: {
    approvedAssetCount: number;
    pageAwareAssetCount: number;
    productsOrServices: string[];
    sourceCount: number;
    outcomeLearning?: {
      reportedCount: number;
      guidance: string[];
      preferredFormats: CreativeFormat[];
      preferredPillars: string[];
    };
  } | null;
  availableAssets: AvailableAssetSummary;
  recentFormats: CreativeFormat[];
  aiVisualPolicy: AiVisualPolicy;
};

export type PersistedCreativeStrategy = {
  id: string;
  projectId: string | null;
  strategy: CreativeStrategy;
};

export type CreativeStrategy = {
  version: 1;
  contentGoal: ContentGoal;
  creativeFormat: CreativeFormat;
  contentPillar: string;
  visualSubject: string;
  visualConcept: string;
  platformReasoning: string;
  formatReasoning: string;
  preferredAssetTypes: PreferredAssetType[];
  requiredEvidence: Array<{
    type: EvidenceType;
    description: string;
    sourceRequired: boolean;
  }>;
  factualClaims: string[];
  aiGeneration: {
    allowed: boolean;
    role:
      | "none"
      | "background"
      | "supporting_scene"
      | "conceptual_metaphor"
      | "decorative_elements"
      | "illustration";
    restrictions: string[];
  };
  layoutRequirements: {
    assetCountMin: number;
    assetCountMax: number;
    requiresHeadline: boolean;
    requiresBody: boolean;
    requiresCta: boolean;
    requiresAnnotations: boolean;
    preferredSlideCount: number | null;
  };
  fallbackFormats: CreativeFormat[];
  confidence: number;
};
