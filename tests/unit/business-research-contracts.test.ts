import { describe, expect, it } from "vitest";
import { ExistingCrawlerBusinessResearchProvider } from "@/lib/business-research/providers/existing-crawler";

describe("business research provider contract", () => {
  it("keeps the legacy crawler behind the provider-neutral capabilities API", () => {
    const capabilities = new ExistingCrawlerBusinessResearchProvider().getCapabilities();
    expect(capabilities).toMatchObject({
      screenshots: false,
      structuredExtraction: false,
      maxFastScanPages: 5,
    });
  });
});
