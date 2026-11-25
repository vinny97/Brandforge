import { describe, expect, it } from "vitest";

import {
  createOnboardingEditorDocument,
  onboardingEditorDocumentRow,
} from "@/lib/creative-editor/onboarding-handoff";

const ids = {
  workspaceId: "10000000-0000-4000-8000-000000000001",
  brandId: "10000000-0000-4000-8000-000000000002",
  projectId: "10000000-0000-4000-8000-000000000003",
  creativeVersionId: "10000000-0000-4000-8000-000000000004",
  userId: "10000000-0000-4000-8000-000000000005",
  assetId: "10000000-0000-4000-8000-000000000006",
};

describe("onboarding editor handoff", () => {
  it("stores the photo separately from the editable headline, body and CTA", async () => {
    const document = await createOnboardingEditorDocument({
      ...ids,
      createdBy: ids.userId,
      outputFormat: "INSTAGRAM_PORTRAIT",
      sourceAsset: { id: ids.assetId, width: 1200, height: 1500 },
      brief: {
        headline: "A calm place to reset",
        supportingCopy: "Thoughtful appointments in a welcoming space.",
        callToAction: "Book your visit",
        caption: "Caption",
        hashtags: [],
        objective: "Show the atmosphere",
        visualConcept: "A calm editorial photo",
        imageSubject: "The studio",
        imagePrompt: "Unused by the editable document",
        templateFamily: "product-spotlight",
        intendedAudience: "Local customers",
        compositionDirection: "Use a photo-led editorial composition.",
        exclusions: [],
      },
      brand: {
        name: "Blossom Room",
        primaryColour: "#794D35",
        accentColour: "#D9A58C",
        backgroundColour: "#241A17",
        foregroundColour: "#FFF8F0",
      },
    });

    expect(document?.sourceAssetIds).toEqual([ids.assetId]);
    expect(
      document?.layers.find((layer) => layer.semanticRole === "PRODUCT_IMAGE"),
    ).toMatchObject({ type: "IMAGE", image: { assetId: ids.assetId } });
    expect(
      document?.layers.find((layer) => layer.semanticRole === "HEADLINE"),
    ).toMatchObject({ type: "TEXT", text: { value: "A calm place to reset" } });
    expect(onboardingEditorDocumentRow({ document })?.status).toBe("SAVED");
  });

  it("does not offer the portrait editor document for unsupported formats", async () => {
    const document = await createOnboardingEditorDocument({
      ...ids,
      createdBy: ids.userId,
      outputFormat: "FACEBOOK_LANDSCAPE",
      sourceAsset: { id: ids.assetId, width: 1200, height: 1500 },
      brief: {
        headline: "A calm place to reset",
        supportingCopy: "Thoughtful appointments.",
        callToAction: "Book your visit",
        caption: "Caption",
        hashtags: [],
        objective: "Show the atmosphere",
        visualConcept: "A calm editorial photo",
        imageSubject: "The studio",
        imagePrompt: "Unused",
        templateFamily: "product-spotlight",
        intendedAudience: "Local customers",
        compositionDirection: "Use a photo-led editorial composition.",
        exclusions: [],
      },
      brand: {
        name: "Blossom Room",
        primaryColour: "#794D35",
        accentColour: "#D9A58C",
        backgroundColour: "#241A17",
        foregroundColour: "#FFF8F0",
      },
    });

    expect(document).toBeNull();
  });
});
