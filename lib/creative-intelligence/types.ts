export type CreativeSourceType = "META_COMPETITOR" | "META_KEYWORD";
export type CreativePatternFormat = "STATIC" | "CAROUSEL";
export type CreativePatternFamily =
  | "NUMBERED_EDUCATIONAL"
  | "PROBLEM_SOLUTION"
  | "COMPARISON"
  | "FEATURE_BREAKDOWN"
  | "TESTIMONIAL_PROOF"
  | "OFFER_ANNOUNCEMENT";

export type CreativeEligibilityResult = {
  eligible: boolean;
  reasons: string[];
  mediaQualityScore: number;
  copyAvailabilityScore: number;
  patternUsefulnessScore: number;
  relevanceScore: number;
};

export type NormalizedMetaAd = {
  externalAdId?: string;
  advertiserName?: string;
  advertiserPageName?: string;
  advertiserPageId?: string;
  advertiserPageUrl?: string;
  sourceUrl: string;
  destinationUrl?: string;
  countryCode?: string;
  platforms: string[];
  mediaType: "IMAGE" | "VIDEO" | "CAROUSEL" | "UNKNOWN";
  mediaUrls: string[];
  bodyText?: string;
  headline?: string;
  cta?: string;
  startDate?: string;
  endDate?: string;
  isActive?: boolean;
  rawPayload: unknown;
};

export type CreativeAnalysisResult = {
  platform: "INSTAGRAM";
  format: "STATIC" | "CAROUSEL" | "UNKNOWN";
  objective:
    | "AWARENESS"
    | "ENGAGEMENT"
    | "EDUCATION"
    | "LEAD_GEN"
    | "CONVERSION"
    | "PROMOTION"
    | "SOCIAL_PROOF"
    | "UNKNOWN";
  awarenessStage:
    | "UNAWARE"
    | "PROBLEM_AWARE"
    | "SOLUTION_AWARE"
    | "PRODUCT_AWARE"
    | "MOST_AWARE"
    | "UNKNOWN";
  hookType?: string;
  hookFormula?: string;
  painPoint?: string;
  desiredOutcome?: string;
  proofMechanism?: string;
  ctaStyle?: string;
  visualStyle: string[];
  layoutStyle: string[];
  textDensity: "LOW" | "MEDIUM" | "HIGH";
  imageRole: string[];
  likelySlideCount?: number;
  primaryAngle?: string;
  secondaryAngles: string[];
  suitableBusinessTypes: string[];
  requiredAssetTypes: string[];
  originalityRiskScore: number;
  confidenceScore: number;
};
