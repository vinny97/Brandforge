export type CompetitorScope =
  | "LOCAL"
  | "REGIONAL"
  | "NATIONAL"
  | "ONLINE"
  | "SAAS"
  | "ECOMMERCE";

export type CompetitorType =
  | "DIRECT_LOCAL"
  | "DIRECT_ONLINE"
  | "REGIONAL"
  | "NATIONAL"
  | "ASPIRATIONAL"
  | "INDIRECT"
  | "NOT_RELEVANT";

export type DiscoverySource =
  | "FIRECRAWL"
  | "AI_FALLBACK"
  | "CUSTOMER"
  | "ADMIN";

export type FirecrawlSearchHit = {
  title: string;
  description: string;
  url: string;
  position: number;
};

export type FilteredSearchHit = FirecrawlSearchHit & {
  domain: string | null;
};

export type RankedCandidate = FilteredSearchHit & {
  is_competitor: boolean;
  competitor_type: CompetitorType;
  relevance_score: number;
  reason: string;
  same_location: boolean;
  same_customer: boolean;
  same_product_or_service: boolean;
  confidence: number;
};

export type ScrapedCompetitorProfile = {
  name: string;
  websiteUrl: string;
  domain: string | null;
  locationText?: string | null;
  shortDescription?: string | null;
  positioning?: string | null;
  offerings?: string[];
  facebookUrl?: string | null;
  instagramUrl?: string | null;
  metaPageId?: string | null;
  metaLibraryUrl?: string | null;
};

/** EXTERNAL-only competitor site enrichment (never customer first-party facts). */
export type CompetitorEnrichmentSnapshot = {
  sourceScope: "EXTERNAL";
  pagesScraped: string[];
  products: string[];
  services: string[];
  pricingSignals: string[];
  offers: string[];
  ctaHooks: string[];
  contentThemes: string[];
  customerSegments: string[];
  confidence: number;
};

export type DiscoveredCompetitor = {
  name: string;
  domain?: string;
  websiteUrl?: string;
  locationText?: string | null;
  shortDescription?: string | null;
  positioning?: string | null;
  offerings?: string[];
  facebookUrl?: string | null;
  instagramUrl?: string | null;
  metaPageId?: string | null;
  metaLibraryUrl?: string | null;
  discoveryQuery?: string;
  discoverySource: DiscoverySource;
  firecrawlResultPosition?: number;
  competitorType?: CompetitorType;
  relevanceScore: number;
  aiReason: string;
  confidence: number;
  sameLocation?: boolean;
  sameCustomer?: boolean;
  sameProductOrService?: boolean;
  metaAdsAvailable: boolean;
  creativeIntelligenceEligible: boolean;
  isCompetitor: boolean;
  preflightStatus?: string;
  rawSearchTitle?: string;
  rawSearchDescription?: string;
  rawSearchUrl?: string;
  /** EXTERNAL website enrichment summary for planning (not customer claims). */
  siteEnrichment?: CompetitorEnrichmentSnapshot;
};

export type CompetitorDiscoveryBrandInput = {
  workspaceId?: string | null;
  brandId?: string | null;
  businessName: string;
  industry?: string | null;
  businessType?: string | null;
  businessModel?: string | null;
  description?: string | null;
  websiteUrl?: string | null;
  targetAudience?: string | null;
  offerings?: string[];
  countryCode?: string | null;
  location?: string | null;
  region?: string | null;
  confirmedCompetitors?: string[];
};
