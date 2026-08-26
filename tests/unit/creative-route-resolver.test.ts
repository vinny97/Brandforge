import { describe, expect, it } from "vitest";

import { resolveCreativeRoute } from "@/lib/creatives/creative-route-resolver";

describe("creative route resolver", () => {
  it("never allows AI for evidence-led before-and-after content", () => {
    const result = resolveCreativeRoute({
      businessType: "LOCAL_SERVICE",
      contentPurpose: "before after result",
      marketingGoal: "trust",
      availableAssetTypes: ["service_image"],
      hasVerifiedBeforeAfter: true,
      hasEligibleReference: true,
    });
    expect(result).toMatchObject({
      presentationStrategy: "BEFORE_AFTER",
      aiAssetPolicy: "FORBIDDEN",
      requiresReference: false,
    });
  });

  it("keeps a real product at the centre of a product story", () => {
    const result = resolveCreativeRoute({
      businessType: "ECOMMERCE",
      contentPurpose: "product story",
      marketingGoal: "conversion",
      availableAssetTypes: ["product_image"],
      hasEligibleReference: true,
    });
    expect(result).toMatchObject({
      presentationStrategy: "MINIMAL_BRANDED_PHOTO",
      requiresRealAsset: true,
      aiAssetPolicy: "SUPPORTING_ONLY",
    });
  });

  it("uses reference AI only for non-evidentiary art direction", () => {
    const result = resolveCreativeRoute({
      businessType: "SAAS",
      contentPurpose: "educational guide",
      marketingGoal: "engagement",
      availableAssetTypes: [],
      hasEligibleReference: true,
    });
    expect(result).toMatchObject({
      presentationStrategy: "AI_REFERENCE_CREATIVE",
      requiresReference: true,
      aiAssetPolicy: "ALLOWED",
    });
  });
});
