import "server-only";

import { getServerEnvironment } from "@/lib/config/env";
import { isFirecrawlBusinessScanEnabled } from "@/lib/config/features";
import { BusinessResearchError } from "./errors";
import type { BusinessResearchProvider, BusinessResearchProviderName } from "./contracts";
import { ExistingCrawlerBusinessResearchProvider } from "./providers/existing-crawler";
import { FirecrawlBusinessResearchProvider } from "./providers/firecrawl";

export function getBusinessResearchProvider(
  requestedProvider?: BusinessResearchProviderName,
): BusinessResearchProvider {
  const useFirecrawl =
    requestedProvider === "FIRECRAWL" ||
    (!requestedProvider &&
      process.env.BUSINESS_RESEARCH_PROVIDER === "firecrawl" &&
      isFirecrawlBusinessScanEnabled());
  if (!useFirecrawl) return new ExistingCrawlerBusinessResearchProvider();
  if (useFirecrawl) {
    if (!isFirecrawlBusinessScanEnabled())
      throw new BusinessResearchError(
        "FIRECRAWL_UNAVAILABLE",
        "Firecrawl research is disabled.",
        false,
      );
    const environment = getServerEnvironment();
    if (!environment.FIRECRAWL_API_KEY)
      throw new BusinessResearchError(
        "FIRECRAWL_API_KEY_MISSING",
        "Firecrawl is not configured.",
        false,
      );
    return new FirecrawlBusinessResearchProvider(environment.FIRECRAWL_API_KEY);
  }
  return new ExistingCrawlerBusinessResearchProvider();
}
