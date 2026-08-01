import type {
  CreativeFormat,
  CreativeStrategy,
} from "@/lib/creatives/strategy/types";
import type { CreativeFallbackReason } from "@/lib/creatives/strategy/typography-suitability";
export const CREATIVE_SOURCE_TYPES = [
  "brand_asset",
  "customer_upload",
  "approved_website_asset",
  "uploaded_screenshot",
  "product_screenshot",
  "approved_website_capture",
  "website_capture",
  "asset_variation",
  "structured_visual",
  "licensed_stock",
  "ai_supporting_visual",
  "typography",
  "none",
] as const;
export type CreativeSourceType = (typeof CREATIVE_SOURCE_TYPES)[number];
export type CreativeSourceCandidate = {
  type: CreativeSourceType;
  id?: string;
  sourceUrl?: string;
  relevance: number;
  quality: number;
  formatFit: number;
  aspectRatioFit: number;
  evidenceFit: number;
  freshness: number;
  brandFit: number;
  policyRejectionReason?: string;
  metadata?: Record<string, unknown>;
};

export type SourceCandidateRejection = {
  candidate: CreativeSourceCandidate;
  reason:
    | "source_type_not_preferred"
    | "below_minimum_score"
    | "evidence_requirement_not_met"
    | "ai_visual_not_permitted"
    | "policy_rejected"
    | "lower_ranked_candidate";
};

export type CreativeSourceResolution = {
  selectedSources: CreativeSourceCandidate[];
  candidates: CreativeSourceCandidate[];
  rejectedCandidates: SourceCandidateRejection[];
  selectedFormat: CreativeFormat;
  originalRequestedFormat: CreativeFormat;
  fallbackApplied: boolean;
  fallbackReason?: CreativeFallbackReason;
  requiresApproval: boolean;
  requiresUserInput: boolean;
};

export type ResolvedCreativeSource = {
  source: CreativeSourceCandidate | null;
  fallbackFormat: CreativeFormat | null;
  requiresUserInput: boolean;
  reason: string;
  strategy: CreativeStrategy;
};
