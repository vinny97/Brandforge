export type StockProviderName = "pexels" | "paid_provider";

export type StockSearchRequest = {
  query: string;
  orientation: "portrait" | "square" | "landscape";
  minimumWidth: number;
  minimumHeight: number;
  pageSize: number;
  safeSearch: boolean;
};

export type StockIntendedUsage =
  | "hook"
  | "background"
  | "conceptual_support"
  | "educational_support"
  | "lifestyle_context";

export type StockAssetProvenance = {
  provider: StockProviderName;
  providerAssetId: string;
  photographerName?: string;
  photographerUrl?: string;
  providerPageUrl?: string;
  licenceName: string;
  licenceUrl?: string;
  termsVersion?: string;
  originalAssetUrl: string;
  retrievedAt: string;
  registeredUseAt?: string;
  intendedUsage: StockIntendedUsage;
};

export type StockSearchResult = {
  id: string;
  width: number;
  height: number;
  imageUrl: string;
  altText: string;
  averageColour?: string;
  provenance: Omit<StockAssetProvenance, "registeredUseAt" | "intendedUsage">;
};

export type StockUsageContext = {
  workspaceId: string;
  brandId: string;
  slideshowId?: string;
  slideshowSlideId?: string;
  intendedUsage: StockIntendedUsage;
};

export interface StockProvider {
  name: StockProviderName;
  searchPhotos(request: StockSearchRequest): Promise<StockSearchResult[]>;
  registerUse(
    result: StockSearchResult,
    context: StockUsageContext,
  ): Promise<void>;
}
