export const businessResearchProviders = [
  "EXISTING_CRAWLER",
  "FIRECRAWL",
] as const;
export type BusinessResearchProviderName =
  (typeof businessResearchProviders)[number];

export type BusinessResearchScanType = "FAST_SCAN" | "DEEP_SCAN";
export type ResearchSourceType =
  | "WEBSITE"
  | "PUBLIC_SOCIAL"
  | "GOOGLE_BUSINESS_PROFILE"
  | "CUSTOMER_CONFIRMED"
  | "CONNECTED_OFFICIAL_API";

export type BusinessResearchRequest = {
  workspaceId: string;
  brandId: string;
  requestedUrl: string;
  scanType: BusinessResearchScanType;
  maxPages: number;
  requestedPageUrls?: string[];
};

export type BusinessResearchPage = {
  url: string;
  title: string | null;
  description: string | null;
  pageType: string;
  headings: string[];
  text: string;
  links: Array<{ url: string; label: string | null }>;
  images: string[];
};

export type BusinessResearchAssetCandidate = {
  url: string;
  sourceUrl: string;
  candidateType: "LOGO" | "IMAGE" | "FAVICON" | "SCREENSHOT";
  confidence: "HIGH" | "MEDIUM" | "LOW";
  width?: number;
  height?: number;
  mimeType?: string;
};

export type BusinessResearchResult = {
  provider: BusinessResearchProviderName;
  canonicalUrl: string;
  pages: BusinessResearchPage[];
  screenshot: BusinessResearchAssetCandidate | null;
  logoCandidates: BusinessResearchAssetCandidate[];
  imageCandidates: BusinessResearchAssetCandidate[];
  faviconUrl: string | null;
  colours: string[];
  fonts: string[];
  socialUrls: string[];
  products: Array<{ name: string; description: string | null; sourceUrl: string }>;
  services: Array<{ name: string; description: string | null; sourceUrl: string }>;
  warnings: string[];
  providerUsage?: { credits?: number; cost?: number };
};

export type BusinessResearchProviderCapabilities = {
  screenshots: boolean;
  structuredExtraction: boolean;
  pageMapping: boolean;
  maxFastScanPages: number;
};

export interface BusinessResearchProvider {
  runFastScan(
    request: BusinessResearchRequest,
  ): Promise<BusinessResearchResult>;
  runDeepScan(
    request: BusinessResearchRequest,
  ): Promise<BusinessResearchResult>;
  getCapabilities(): BusinessResearchProviderCapabilities;
}
