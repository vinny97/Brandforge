import { describe, expect, it } from "vitest";
import {
  assertBusinessResearchRequest,
  businessResearchPageBudgets,
} from "@/lib/business-research/contracts";
import { ExistingCrawlerBusinessResearchProvider } from "@/lib/business-research/providers/existing-crawler";

describe("business research provider contract", () => {
  it("keeps the legacy crawler behind the provider-neutral capabilities API", () => {
    const capabilities = new ExistingCrawlerBusinessResearchProvider().getCapabilities();
    expect(capabilities).toMatchObject({
      scrape: true,
      screenshot: false,
      structuredExtraction: false,
    });
  });

  it("enforces bounded, versioned provider requests before work is queued", () => {
    expect(() =>
      assertBusinessResearchRequest({
        workspaceId: "workspace-1",
        brandId: "brand-1",
        requestedUrl: "https://example.com",
        scanType: "FAST_SCAN",
        pageBudget: businessResearchPageBudgets.FAST_SCAN.maximum + 1,
        scanVersion: "v1",
        pageSelectionVersion: "pages-v1",
        idempotencyKey: "key-1",
      }),
    ).toThrow("FAST_SCAN page budget cannot exceed 6 pages.");
  });
});
