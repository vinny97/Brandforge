import type { BrandKnowledge } from "@/lib/brand-knowledge/types";
import type { ContextSignal } from "@/lib/context-hub/types";

export const opportunityCategories = [
  "SPORTS",
  "WEATHER",
  "SEASONAL",
  "HOLIDAY",
  "PRODUCT",
  "SERVICE",
  "EVENT",
  "ANNOUNCEMENT",
  "LOCAL",
  "PROMOTION",
  "GENERAL",
] as const;
export type OpportunityCategory = (typeof opportunityCategories)[number];

export const opportunityPriorities = ["LOW", "MEDIUM", "HIGH"] as const;
export type OpportunityPriority = (typeof opportunityPriorities)[number];

export const opportunityStatuses = [
  "NEW",
  "VIEWED",
  "GENERATED",
  "SCHEDULED",
  "PUBLISHED",
  "DISMISSED",
  "EXPIRED",
] as const;
export type OpportunityStatus = (typeof opportunityStatuses)[number];

export const opportunityContentFormats = [
  "INSTAGRAM_POST",
  "CAROUSEL",
  "STORY",
  "REEL",
  "FACEBOOK",
  "LINKEDIN",
  "X",
  "BLOG",
] as const;
export type OpportunityContentFormat =
  (typeof opportunityContentFormats)[number];

export type OpportunityReason = {
  code: string;
  label: string;
  points: number;
  source: string;
  evidence: Record<string, unknown>;
};

export type OpportunitySupportType =
  | "PRODUCT"
  | "SERVICE"
  | "GOAL"
  | "CAMPAIGN"
  | "SEASONAL_PRODUCT"
  | "LOCAL_EVENT"
  | "SPORTS_INTEREST";

export type OpportunitySupport = {
  type: OpportunitySupportType;
  id?: string;
  label: string;
};

export type ActiveCampaignOpportunityContext = {
  id: string;
  name: string;
  objective: string;
  offer: string | null;
  startDate: string | null;
  endDate: string | null;
};

export type OpportunityMetadata = {
  reasons: OpportunityReason[];
  recommendedFormats: OpportunityContentFormat[];
  context: Record<string, unknown>;
  sourceIds: string[];
  subjects: string[];
  audience?: string | null;
  products?: string[];
  services?: string[];
  supports?: OpportunitySupport[];
  startsAt?: string;
};

export type Opportunity = {
  id: string;
  brandId: string;
  title: string;
  summary: string;
  category: OpportunityCategory;
  priority: OpportunityPriority;
  confidence: number;
  score: number;
  expiresAt: Date;
  reasons: OpportunityReason[];
  recommendedFormats: OpportunityContentFormat[];
  context: Record<string, unknown>;
  status: OpportunityStatus;
  createdAt: Date;
  fingerprint: string;
  snoozedUntil?: Date | null;
  generatedProjectId?: string | null;
  metadata: OpportunityMetadata;
  supports: OpportunitySupport[];
};

export type CandidateMatches = {
  businessCategory?: boolean;
  businessGoal?: boolean;
  contextPreference?: boolean;
  websiteOffering?: boolean;
  seasonalProduct?: boolean;
  campaign?: boolean;
};

export type CandidateOpportunity = {
  candidateKey: string;
  brandId: string;
  sourceId: string;
  source: string;
  title: string;
  summary: string;
  category: OpportunityCategory;
  confidence: number;
  startsAt?: Date;
  expiresAt: Date;
  mergeKeys: string[];
  subjects: string[];
  recommendedFormats: OpportunityContentFormat[];
  context: Record<string, unknown>;
  audience?: string | null;
  products?: string[];
  services?: string[];
  supports?: OpportunitySupport[];
  matches: CandidateMatches;
  reasons?: OpportunityReason[];
};

export type OpportunityProviderInput = {
  brandId: string;
  now: Date;
  knowledge: BrandKnowledge;
  signals: ContextSignal[];
  campaigns: ActiveCampaignOpportunityContext[];
};

export interface OpportunityCandidateProvider {
  id: string;
  collect(input: OpportunityProviderInput): Promise<CandidateOpportunity[]>;
}

export type ScoredOpportunity = CandidateOpportunity & {
  score: number;
  priority: OpportunityPriority;
  reasons: OpportunityReason[];
  fingerprint: string;
  sourceIds: string[];
};
