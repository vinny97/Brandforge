import { describe, expect, it } from "vitest";
import {
  buildWebsiteAssetContext,
  deduplicateWebsiteImageCandidates,
  extractMarkdownImageContexts,
} from "@/lib/business-research/website-asset-discovery";

describe("Firecrawl website asset discovery", () => {
  it("extracts image alt text and nearby page context", () => {
    const contexts = extractMarkdownImageContexts(
      [
        "# Scheduling",
        "Plan a full week in minutes.",
        "![BrandForge scheduling dashboard](/images/scheduler.png)",
        "Review every post before publishing.",
      ].join("\n"),
      "https://brandforge.example/features",
    );
    expect(
      contexts.get("https://brandforge.example/images/scheduler.png"),
    ).toMatchObject({
      altText: "BrandForge scheduling dashboard",
      nearbyHeading: "Scheduling",
    });
  });

  it("classifies a screenshot and records confirmed-domain ownership", () => {
    expect(
      buildWebsiteAssetContext({
        imageUrl: "https://cdn.example.com/app-dashboard.webp",
        pageUrl: "https://example.com/features",
        pageTitle: "Content scheduling",
        pageType: "service",
        markdownContext: {
          altText: "Weekly planner dashboard screenshot",
          nearbyHeading: "See the planner",
        },
      }),
    ).toMatchObject({
      inferredAssetType: "product_screenshot",
      ownershipBasis: "confirmed_domain",
      approvalStatus: "proposed",
      pageUrl: "https://example.com/features",
    });
  });

  it("deduplicates repeated image URLs discovered across approved pages", () => {
    const candidate = {
      url: "https://cdn.example.com/product.jpg",
      sourceUrl: "https://example.com/",
      candidateType: "IMAGE" as const,
      confidence: "MEDIUM" as const,
    };
    expect(
      deduplicateWebsiteImageCandidates([
        candidate,
        { ...candidate, sourceUrl: "https://example.com/products" },
      ]),
    ).toHaveLength(1);
  });
});
