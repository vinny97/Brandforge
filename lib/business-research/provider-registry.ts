import "server-only";

import { getServerEnvironment } from "@/lib/config/env";
import { isFirecrawlBusinessScanEnabled } from "@/lib/config/features";
import type { BusinessResearchProvider } from "./contracts";
import { ExistingCrawlerBusinessResearchProvider } from "./providers/existing-crawler";

export function getBusinessResearchProvider(): BusinessResearchProvider {
  const environment = getServerEnvironment();
  // Firecrawl is intentionally not selected until its concrete implementation
  // and internal-workspace gate land in O3.
  if (
    environment.BUSINESS_RESEARCH_PROVIDER === "firecrawl" &&
    isFirecrawlBusinessScanEnabled()
  )
    throw new Error("FIRECRAWL_PROVIDER_NOT_READY");
  return new ExistingCrawlerBusinessResearchProvider();
}
