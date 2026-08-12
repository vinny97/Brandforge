import { describe, expect, it } from "vitest";

import { resolvePresentationStrategy } from "@/lib/templates/presentation-strategy";
import { selectTemplate } from "@/lib/templates/selection";
import { beforeAfterProofGrid01 } from "@/lib/templates/final-approved/organic-social/template-definitions";

describe("organic social presentation strategy", () => {
  it("defaults a real asset post to an organic photo", () => {
    expect(resolvePresentationStrategy({ hasRealAsset: true })).toEqual({
      creativeContext: "ORGANIC_SOCIAL",
      strategy: "PHOTO_ONLY",
    });
  });

  it("uses an organic template for a verified proof pair", () => {
    expect(
      resolvePresentationStrategy({
        hasRealAsset: true,
        hasVerifiedBeforeAfterPair: true,
      }),
    ).toEqual({
      creativeContext: "ORGANIC_SOCIAL",
      strategy: "ORGANIC_TEMPLATE",
    });
  });

  it("does not promote a promotional strategy without supporting evidence", () => {
    expect(
      resolvePresentationStrategy({
        requestedContext: "PROMOTIONAL_SOCIAL",
        hasRealAsset: true,
        hasPromotionEvidence: false,
      }),
    ).toEqual({
      creativeContext: "ORGANIC_SOCIAL",
      strategy: "PHOTO_ONLY",
    });
  });

  it("selects the approved proof grid as an organic template", () => {
    const selection = selectTemplate([beforeAfterProofGrid01], {
      category: "BEFORE_AFTER",
      assetCount: 3,
      tone: "EDITORIAL",
      format: "INSTAGRAM_PORTRAIT",
      platform: "INSTAGRAM",
      creativeFormat: "before_after",
      creativeContext: "ORGANIC_SOCIAL",
      businessType: "LOCAL_SERVICE",
      purpose: "before_after",
      marketingGoal: "trust",
    });
    expect(selection.template?.id).toBe("before-after-proof-grid-01");
  });
});
