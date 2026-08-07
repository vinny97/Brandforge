/** Provider-neutral business research contracts. No provider response types leak
 * past this boundary. */
export const businessResearchProviders = [
  "LEGACY_ANALYZER",
  "FIRECRAWL",
] as const;
export type BusinessResearchProviderName =
  (typeof businessResearchProviders)[number];

export type BusinessResearchScanType = "FAST_SCAN" | "DEEP_SCAN";

export const businessResearchPageBudgets = {
  FAST_SCAN: { default: 5, maximum: 6 },
  /** Default 10 useful pages; hard max 20 for rich multi-category sites. */
  DEEP_SCAN: { default: 10, maximum: 20, minimum: 5 },
} as const;

export type ResearchSourceType =
  | "WEBSITE"
  | "PUBLIC_SOCIAL"
  | "GOOGLE_BUSINESS_PROFILE"
  | "CUSTOMER_CONFIRMED"
  | "CONNECTED_OFFICIAL_API";

export type BusinessResearchLink = {
  url: string;
  label?: string | null;
};

export type BusinessResearchBinaryCandidate = {
  url: string;
  sourceUrl: string;
  mimeType?: string;
};

export const websiteAssetTypes = [
  "product_photo",
  "service_photo",
  "product_screenshot",
  "founder_photo",
  "team_photo",
  "location_photo",
  "packaging_photo",
  "logo",
  "icon",
  "testimonial_avatar",
  "decorative",
  "unknown",
] as const;

export type WebsiteAssetType = (typeof websiteAssetTypes)[number];

export type WebsiteAssetContext = {
  pageUrl: string;
  pageTitle?: string;
  altText?: string;
  nearbyHeading?: string;
  nearbyText?: string;
  inferredAssetType: WebsiteAssetType;
  inferredSubjects: string[];
  relatedProductOrService?: string;
  ownershipBasis: "confirmed_domain";
  approvalStatus: "proposed";
};

export type BusinessResearchAssetCandidate = BusinessResearchBinaryCandidate & {
  candidateType: "LOGO" | "IMAGE" | "FAVICON" | "SCREENSHOT";
  confidence: "HIGH" | "MEDIUM" | "LOW";
  width?: number;
  height?: number;
  websiteContext?: WebsiteAssetContext;
};

export type BusinessResearchImageCandidate = BusinessResearchAssetCandidate & {
  candidateType: "IMAGE";
};

export type BusinessResearchBrandingCandidate = {
  logoCandidates: BusinessResearchAssetCandidate[];
  faviconUrl?: string | null;
  colours: string[];
  fonts: string[];
};

export type BusinessResearchRequest = {
  workspaceId: string;
  brandId: string;
  requestedUrl: string;
  canonicalUrl?: string;
  scanType: BusinessResearchScanType;
  pageBudget: number;
  scanVersion: string;
  pageSelectionVersion: string;
  idempotencyKey: string;
  requestedPageUrls?: string[];
};

export type BusinessResearchPageResult = {
  requestedUrl: string;
  finalUrl: string;
  canonicalUrl?: string;
  title?: string;
  description?: string;
  markdown?: string;
  pageType: string;
  headings: string[];
  links: BusinessResearchLink[];
  images: BusinessResearchImageCandidate[];
  screenshot?: BusinessResearchBinaryCandidate;
  branding?: BusinessResearchBrandingCandidate;
  warnings: string[];
};

export type BusinessResearchResult = {
  provider: BusinessResearchProviderName;
  scanType: BusinessResearchScanType;
  requestedUrl: string;
  canonicalUrl: string;
  pages: BusinessResearchPageResult[];
  pagesRequested: number;
  pagesProcessed: number;
  screenshot: BusinessResearchAssetCandidate | null;
  logoCandidates: BusinessResearchAssetCandidate[];
  imageCandidates: BusinessResearchImageCandidate[];
  faviconUrl: string | null;
  colours: string[];
  fonts: string[];
  socialUrls: string[];
  products: Array<{
    name: string;
    description: string | null;
    sourceUrl: string;
    confidenceScore?: number;
  }>;
  services: Array<{
    name: string;
    description: string | null;
    sourceUrl: string;
    confidenceScore?: number;
  }>;
  /** Optional structured enrichment from page markdown + Firecrawl JSON. */
  structuredExtraction?: {
    features: Array<{ value: string; sourceUrl: string; confidenceScore: number }>;
    benefits: Array<{ value: string; sourceUrl: string; confidenceScore: number }>;
    faqs: Array<{
      question: string;
      answer: string;
      category?: string;
      sourceUrl: string;
      confidenceScore: number;
    }>;
    testimonials: Array<{
      quote: string;
      sourceUrl: string;
      confidenceScore: number;
      verifiedForMarketingUse: boolean;
    }>;
    offers: Array<{ value: string; sourceUrl: string; confidenceScore: number }>;
    valuePropositions: Array<{
      value: string;
      sourceUrl: string;
      confidenceScore: number;
    }>;
    contentOpportunities: Array<{
      title: string;
      summary: string;
      opportunityType: string;
      sourceUrls: string[];
      relevanceScore: number;
    }>;
    extractionConfidence: number;
  };
  /**
   * Firecrawl schema-based JSON extraction (homepage / high-value pages).
   * Evidence only — never customer-facing copy by itself.
   */
  firecrawlStructuredFacts?: {
    businessName?: string | null;
    descriptionEvidence: string[];
    products: Array<{ name: string; description: string | null }>;
    services: Array<{ name: string; description: string | null }>;
    features: string[];
    targetCustomers: string[];
    businessModel?: string | null;
    locations: string[];
    offers: string[];
    keyDifferentiators: string[];
    claims: string[];
    faqTopics: string[];
    testimonials: Array<{ quote: string; source?: string }>;
    socialProfiles: Record<string, string>;
    brandTerms: string[];
    contentTopics: string[];
    sourceUrl: string;
  } | null;
  /**
   * Business-model specialised intelligence (ecommerce products, SaaS, local).
   * Proper entities — not only free-text description fields.
   */
  specialisedIntelligence?: {
    kind: string;
    ecommerce: {
      products: Array<{
        name: string;
        url: string | null;
        description: string | null;
        price: string | null;
        currency: string | null;
        salePrice: string | null;
        category: string | null;
        variants: string[];
        sku: string | null;
        availability: string | null;
        imageUrls: string[];
        features: string[];
        benefits: string[];
        ingredientsMaterials: string[];
        useCases: string[];
        collection: string | null;
        sourceUrl: string;
        confidence: number;
      }>;
    } | null;
    saas: {
      productName: string | null;
      jobToBeDone: string | null;
      features: Array<{ value: string; sourceUrl: string; confidence: number }>;
      integrations: string[];
      pricingPlans: Array<{
        name: string;
        price: string | null;
        billingPeriod: string | null;
        sourceUrl: string;
      }>;
      useCases: string[];
      targetCustomerTypes: string[];
      industries: string[];
      workflows: string[];
      comparisons: string[];
      securityClaims: string[];
      customerStories: string[];
      sourceUrls: string[];
    } | null;
    local: {
      services: Array<{
        name: string;
        description: string | null;
        price: string | null;
        sourceUrl: string;
        confidence: number;
      }>;
      serviceAreas: string[];
      location: string | null;
      openingHours: string[];
      bookingLinks: string[];
      team: string[];
      localDifferentiators: string[];
      hasBeforeAfterEvidence: boolean;
      sourceUrls: string[];
    } | null;
    summary: {
      productCount: number;
      serviceCount: number;
      featureCount: number;
      pricingPlanCount: number;
      locationSignals: number;
    };
  } | null;
  selectedPageUrls?: string[];
  businessTypeHint?: string;
  providerUsage?: { credits?: number; cost?: number };
  warnings: string[];
  startedAt: string;
  completedAt: string;
};

export type BusinessResearchProviderCapabilities = {
  scrape: boolean;
  map: boolean;
  screenshot: boolean;
  branding: boolean;
  links: boolean;
  images: boolean;
  structuredExtraction: boolean;
};

export interface BusinessResearchProvider {
  readonly name: BusinessResearchProviderName;
  runFastScan(
    request: BusinessResearchRequest,
  ): Promise<BusinessResearchResult>;
  runDeepScan(
    request: BusinessResearchRequest,
  ): Promise<BusinessResearchResult>;
  getCapabilities(): BusinessResearchProviderCapabilities;
}

export function assertBusinessResearchRequest(
  request: BusinessResearchRequest,
) {
  const limits = businessResearchPageBudgets[request.scanType];
  if (!Number.isInteger(request.pageBudget) || request.pageBudget < 1)
    throw new Error(
      "Business research page budget must be a positive integer.",
    );
  if (request.pageBudget > limits.maximum)
    throw new Error(
      `${request.scanType} page budget cannot exceed ${limits.maximum} pages.`,
    );
  if (
    !request.scanVersion ||
    !request.pageSelectionVersion ||
    !request.idempotencyKey
  )
    throw new Error(
      "Business research requests must be versioned and idempotent.",
    );
  return request;
}
