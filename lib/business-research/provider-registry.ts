import "server-only";

import { getServerEnvironment } from "@/lib/config/env";
import { isFirecrawlBusinessScanEnabled } from "@/lib/config/features";
import type { BusinessResearchProvider, BusinessResearchProviderName } from "./contracts";
import { ExistingCrawlerBusinessResearchProvider } from "./providers/existing-crawler";
import { FirecrawlBusinessResearchProvider } from "./providers/firecrawl";

export function getBusinessResearchProvider(
  requestedProvider?: BusinessResearchProviderName,
): BusinessResearchProvider {
  const environment = getServerEnvironment();
  const useFirecrawl = requestedProvider === "FIRECRAWL" || (
    !requestedProvider && environment.BUSINESS_RESEARCH_PROVIDER === "firecrawl" && isFirecrawlBusinessScanEnabled()
  );
  if (useFirecrawl) {
    if (!isFirecrawlBusinessScanEnabled())
      throw new Error("FEATURE_FIRECRAWL_BUSINESS_SCAN is required for Firecrawl research.");
    if (!environment.FIRECRAWL_API_KEY)
      throw new Error("FIRECRAWL_API_KEY is required when Firecrawl scanning is enabled.");
    return new FirecrawlBusinessResearchProvider(environment.FIRECRAWL_API_KEY);
  }
  return new ExistingCrawlerBusinessResearchProvider();
}
