import { describe, expect, it } from "vitest";

import { resolveCreativeReferences } from "@/lib/creatives/reference-library";

const references = [
  {
    id: "ecommerce-product",
    source: "PREDIS_REFERENCE" as const,
    businessTypes: ["ECOMMERCE"],
    contentPurposes: ["PRODUCT_STORY"],
    marketingGoals: ["CONVERSION"],
    creativeContext: "ORGANIC_SOCIAL" as const,
    layoutFamily: "product_editorial",
    styleTags: ["editorial"],
    assetRequirements: ["product_image"],
    organicSuitabilityScore: 0.92,
    reusabilityScore: 0.88,
    visualQualityScore: 0.91,
    enabled: true,
  },
  {
    id: "generic-guide",
    source: "PREDIS_REFERENCE" as const,
    businessTypes: ["GENERIC"],
    contentPurposes: ["EDUCATION"],
    marketingGoals: ["ENGAGEMENT"],
    creativeContext: "ORGANIC_SOCIAL" as const,
    layoutFamily: "guide",
    styleTags: ["minimal"],
    assetRequirements: [],
    organicSuitabilityScore: 0.8,
    reusabilityScore: 0.7,
    visualQualityScore: 0.75,
    enabled: true,
  },
];

describe("creative reference resolver", () => {
  it("ranks an asset-compatible business and purpose match first", () => {
    const [result] = resolveCreativeReferences({
      references,
      businessType: "ECOMMERCE",
      contentPurpose: "PRODUCT_STORY",
      marketingGoal: "CONVERSION",
      creativeContext: "ORGANIC_SOCIAL",
      availableAssetTypes: ["product_image"],
    });
    expect(result.reference.id).toBe("ecommerce-product");
    expect(result.reasons).toContain("asset compatible");
  });

  it("penalises a recently used layout", () => {
    const results = resolveCreativeReferences({
      references,
      businessType: "ECOMMERCE",
      contentPurpose: "PRODUCT_STORY",
      marketingGoal: "CONVERSION",
      creativeContext: "ORGANIC_SOCIAL",
      availableAssetTypes: ["product_image"],
      recentReferenceIds: ["ecommerce-product"],
      recentLayoutFamilies: ["product_editorial"],
    });
    expect(results[0].reference.id).toBe("generic-guide");
  });
});
