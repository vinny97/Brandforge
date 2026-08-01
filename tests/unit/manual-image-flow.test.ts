import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { internalTemplateDefinitions } from "@/lib/templates/internal-template-definitions";
import {
  finaliseManualImageDraft,
  createManualImageDraft,
  reviseManualImageCopy,
} from "@/lib/templates/manual-image-flow";
import {
  qualifiedDefinitions,
  qualifyTemplateDefinitions,
} from "@/lib/templates/qualification";

const templates = qualifiedDefinitions(
  internalTemplateDefinitions,
  qualifyTemplateDefinitions(internalTemplateDefinitions),
);
const asset = {
  id: "asset-1",
  workspace_id: "workspace-1",
  brand_id: "brand-1",
  source: "UPLOAD",
  type: "IMAGE",
  mime_type: "image/png",
  width: 1200,
  height: 1200,
  approval_status: "APPROVED" as const,
  eligibility_status: "READY_TO_USE" as const,
  is_preferred: true,
  do_not_use: false,
};
const base = {
  templates,
  category: "PRODUCT_SHOWCASE" as const,
  tone: "EDITORIAL" as const,
  format: "INSTAGRAM_SQUARE" as const,
  platform: "INSTAGRAM" as const,
};

describe("manual template image flow", () => {
  it("previews the approved asset proposal, selected template and bounded copy before final render", () => {
    const draft = createManualImageDraft({
      ...base,
      topic: "Morning coffee",
      copy: { headline: "Made for mornings", cta: "Visit" },
      selectedAssets: [asset],
    });

    expect(draft.template?.id).toBe("editorial-split");
    expect(draft.assetProposal.map((candidate) => candidate.id)).toEqual([
      "asset-1",
    ]);
    expect(
      reviseManualImageCopy(draft, { headline: "Made daily", cta: "Visit" })
        .copy.headline,
    ).toBe("Made daily");
  });

  it("uses typography only after an explicit user selection and suitability decision", async () => {
    const draft = createManualImageDraft({
      ...base,
      topic: "A founder note",
      category: "QUOTE",
      copy: { headline: "A quiet daily ritual", cta: "Discover" },
      selectedAssets: [],
      intentionalTypography: {
        selectionReason: "USER_SELECTED",
        suitability: {
          suitable: true,
          reason: "short_opinion_or_statement",
          requiresApproval: true,
        },
      },
    });
    const rendered = await finaliseManualImageDraft({
      draft,
      format: "INSTAGRAM_SQUARE",
      platform: "INSTAGRAM",
      brand: {
        name: "Harbour",
        primaryColour: "#222222",
        accentColour: "#A5FF4F",
        backgroundColour: "#19172F",
        foregroundColour: "#FFFFFF",
      },
    });

    expect(draft.fallback).toBe("INTENTIONAL_TYPOGRAPHY");
    expect(rendered.metadata.imageHashes).toEqual([]);
  });

  it("asks for another source instead of silently creating typography", () => {
    const draft = createManualImageDraft({
      ...base,
      topic: "Show the product in action",
      copy: { headline: "See how it works" },
      selectedAssets: [],
    });

    expect(draft.fallback).toBe("USER_INPUT_REQUIRED");
    expect(draft.template).toBeNull();
  });

  it("rejects a final render whose supplied bytes do not match the approved proposal", async () => {
    const draft = createManualImageDraft({
      ...base,
      topic: "Morning coffee",
      copy: { headline: "Made for mornings" },
      selectedAssets: [asset],
    });
    const image = await sharp({
      create: { width: 1200, height: 1200, channels: 3, background: "#333333" },
    })
      .png()
      .toBuffer();
    await expect(
      finaliseManualImageDraft({
        draft,
        format: "INSTAGRAM_SQUARE",
        platform: "INSTAGRAM",
        brand: {
          name: "Harbour",
          primaryColour: "#222222",
          accentColour: "#A5FF4F",
          backgroundColour: "#19172F",
          foregroundColour: "#FFFFFF",
        },
        approvedImageBytes: [image, image],
      }),
    ).rejects.toThrow("exactly the approved assets");
  });
});
