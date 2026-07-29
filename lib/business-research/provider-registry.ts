import "server-only";

import { getServerEnvironment } from "@/lib/config/env";
import { isFirecrawlBusinessScanEnabled } from "@/lib/config/features";
import type { BusinessResearchProvider } from "./contracts";
import { ExistingCrawlerBusinessResearchProvider } from "./providers/existing-crawler";
import { FirecrawlBusinessResearchProvider } from "./providers/firecrawl";

export function getBusinessResearchProvider(): BusinessResearchProvider {
  const environment = getServerEnvironment();
  if (
    environment.BUSINESS_RESEARCH_PROVIDER === "firecrawl" &&
    isFirecrawlBusinessScanEnabled()
  ) {
    if (!environment.FIRECRAWL_API_KEY)
      throw new Error("FIRECRAWL_API_KEY is required when Firecrawl scanning is enabled.");
    return new FirecrawlBusinessResearchProvider(environment.FIRECRAWL_API_KEY);
  }
  return new ExistingCrawlerBusinessResearchProvider();
}
