import { describe, expect, it } from "vitest";
import {
  createCreativeProvenance,
  provenanceFromOrganicPhoto,
  readCreativeProvenance,
} from "@/lib/creatives/provenance";

describe("creative provenance", () => {
  it("survives the existing metadata write/read shape", () => {
    const provenance = createCreativeProvenance({
      presentationStrategy: "ORGANIC_TEMPLATE",
      creativeContext: "ORGANIC_SOCIAL",
      assetSource: "WEBSITE",
      assetIds: ["asset-1"],
      templateProvider: "INTERNAL",
      templateId: "before-after-proof-grid-01",
      resolverScore: 0.94,
      aiUsed: false,
      cropMode: "TEMPLATE",
    });
    expect(readCreativeProvenance({ renderRecipe: { provenance } })).toEqual(
      provenance,
    );
  });
  it("maps PHOTO_ONLY output without inventing template or AI fields", () => {
    expect(
      provenanceFromOrganicPhoto({
        provenance: {
          presentationStrategy: "PHOTO_ONLY",
          selectedAssetId: "asset-1",
          assetSource: "CUSTOMER_UPLOAD",
          resolverScore: 0.98,
          cropMode: "COVER",
          brandingApplied: false,
          fallbackReason: null,
        },
      }),
    ).toMatchObject({
      presentationStrategy: "PHOTO_ONLY",
      assetIds: ["asset-1"],
      aiUsed: false,
      brandingApplied: false,
    });
  });
  it("records the evidence-free fallback as non-AI", () => {
    const provenance = createCreativeProvenance({
      presentationStrategy: "TYPOGRAPHY_TEMPLATE",
      aiUsed: false,
      fallbackReason: "evidence_free_before_ai",
    });
    expect(readCreativeProvenance({ provenance })).toEqual(provenance);
  });
});
