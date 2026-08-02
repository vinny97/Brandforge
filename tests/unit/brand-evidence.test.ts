import { describe, expect, it } from "vitest";
import {
  evidenceSummaryForStrategy,
  type AdaptiveBrandEvidence,
} from "@/lib/content-intelligence/brand-evidence";

describe("adaptive brand evidence", () => {
  it("summarises existing provenance-aware sources without copying the records", () => {
    const evidence: AdaptiveBrandEvidence = {
      classification: null,
      sources: [{ url: "https://example.com/signal", type: "WEBSITE" }],
      assets: [
        {
          id: "asset-1",
          type: "SCREENSHOT",
          subjectTags: ["signal"],
          sourcePageUrl: "https://example.com/signal",
          sourcePageTitle: "Signal",
          sourcePageHeading: "Creator analytics",
          relatedProductOrService: "Signal",
        },
      ],
      outcomeLearning: null,
      summary: {
        approvedAssetCount: 1,
        pageAwareAssetCount: 1,
        productsOrServices: ["Signal"],
      },
    };
    expect(evidenceSummaryForStrategy(evidence)).toEqual({
      approvedAssetCount: 1,
      pageAwareAssetCount: 1,
      productsOrServices: ["Signal"],
      sourceCount: 1,
    });
  });
});
