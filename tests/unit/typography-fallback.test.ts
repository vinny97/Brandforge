import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { internalTemplateDefinitions } from "@/lib/templates/internal-template-definitions";
import {
  qualifiedDefinitions,
  qualifyTemplateDefinitions,
} from "@/lib/templates/qualification";
import {
  planTypographyFallback,
  renderTypographyFallback,
} from "@/lib/templates/typography-fallback";

const templates = qualifiedDefinitions(
  internalTemplateDefinitions,
  qualifyTemplateDefinitions(internalTemplateDefinitions),
);

describe("typography-led fallback", () => {
  it("selects a qualified no-image template only after an intentional strategy decision", () => {
    const plan = planTypographyFallback({
      templates,
      category: "QUOTE",
      tone: "EDITORIAL",
      format: "INSTAGRAM_PORTRAIT",
      platform: "INSTAGRAM",
      assetReasonCodes: ["NO_APPROVED_ASSETS"],
      selectionReason: "STRATEGY_SELECTED",
      suitability: {
        suitable: true,
        reason: "short_opinion_or_statement",
        requiresApproval: false,
      },
    });

    expect(plan.kind).toBe("TYPOGRAPHY");
    expect(plan.template?.id).toBe("modernist-grid");
    expect(plan.template?.requirements.supportsNoImage).toBe(true);
    expect(plan.selectionReason).toBe("STRATEGY_SELECTED");
  });

  it("renders an image-free preview through the normal qualified renderer", async () => {
    const plan = planTypographyFallback({
      templates,
      category: "QUOTE",
      tone: "EDITORIAL",
      format: "INSTAGRAM_SQUARE",
      platform: "INSTAGRAM",
      selectionReason: "USER_SELECTED",
      suitability: {
        suitable: true,
        reason: "short_opinion_or_statement",
        requiresApproval: false,
      },
    });
    const rendered = await renderTypographyFallback({
      plan,
      format: "INSTAGRAM_SQUARE",
      platform: "INSTAGRAM",
      brand: {
        name: "Harbour",
        primaryColour: "#222222",
        accentColour: "#A5FF4F",
        backgroundColour: "#19172F",
        foregroundColour: "#FFFFFF",
      },
      copy: { headline: "Small rituals make the day", cta: "Discover" },
    });

    const metadata = await sharp(rendered.bytes).metadata();
    expect(metadata.width).toBe(1080);
    expect(rendered.metadata.imageHashes).toEqual([]);
  });

  it("rejects typography when the strategic suitability check fails", () => {
    expect(() =>
      planTypographyFallback({
        templates,
        category: "PRODUCT_SHOWCASE",
        tone: "EDITORIAL",
        format: "INSTAGRAM_PORTRAIT",
        platform: "INSTAGRAM",
        selectionReason: "STRATEGIC_FALLBACK",
        suitability: {
          suitable: false,
          reason: "message_requires_demonstration",
          requiresApproval: false,
        },
      }),
    ).toThrow("not strategically suitable");
  });
});
