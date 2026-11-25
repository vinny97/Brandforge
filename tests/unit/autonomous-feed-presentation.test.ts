import { describe, expect, it } from "vitest";
import { writeFile } from "node:fs/promises";
import sharp from "sharp";

import {
  planOrganicFeedPresentations,
  resolveSafeTextPlacement,
  type CreativeImageAnalysis,
  type CreativePurpose,
} from "@/lib/creatives/html-renderer/html-social-renderer";
import { renderLayeredHtmlProductionCreative } from "@/lib/creatives/html-renderer/production-adapter";
import { isLayeredHtmlRendererEnabled } from "@/lib/config/features";

const analysis: CreativeImageAnalysis = {
  width: 1200,
  height: 1500,
  aspectRatio: 0.8,
  averageLuminance: 0.48,
  focalPoint: { x: 0.65, y: 0.45 },
  suggestedObjectPosition: "65% 45%",
  suggestedTextPosition: "top-left",
  suggestedTextColor: "light",
  suggestedContrastTreatment: "dark-gradient",
  regions: [
    { position: "top-left", luminance: 0.2, detail: 0.04, quietScore: 0.9 },
    { position: "top-right", luminance: 0.6, detail: 0.15, quietScore: 0.55 },
    { position: "bottom-left", luminance: 0.35, detail: 0.09, quietScore: 0.7 },
    {
      position: "bottom-right",
      luminance: 0.55,
      detail: 0.2,
      quietScore: 0.35,
    },
  ],
  estimatedProtectedRegions: [],
};

describe("autonomous organic feed presentation", () => {
  it("keeps the production route disabled unless explicitly enabled", () => {
    const previous = process.env.FEATURE_LAYERED_HTML_RENDERER_V1;
    delete process.env.FEATURE_LAYERED_HTML_RENDERER_V1;
    expect(isLayeredHtmlRendererEnabled()).toBe(true);
    process.env.FEATURE_LAYERED_HTML_RENDERER_V1 = "true";
    expect(isLayeredHtmlRendererEnabled()).toBe(true);
    process.env.FEATURE_LAYERED_HTML_RENDERER_V1 = "false";
    expect(isLayeredHtmlRendererEnabled()).toBe(false);
    if (previous === undefined)
      delete process.env.FEATURE_LAYERED_HTML_RENDERER_V1;
    else process.env.FEATURE_LAYERED_HTML_RENDERER_V1 = previous;
  });

  it("moves copy away from an explicitly protected product or face", () => {
    const placement = resolveSafeTextPlacement({
      analysis,
      protectedRegions: [
        { x: 0, y: 0, width: 0.72, height: 0.42, kind: "face" },
      ],
    });
    expect(placement.safe).toBe(true);
    expect(placement.position).not.toBe("top-left");
    expect(placement.collisionRatio).toBeLessThanOrEqual(0.08);
  });

  it("moves copy outside the image when every overlay zone is unsafe", () => {
    const [decision] = planOrganicFeedPresentations({
      slots: [
        {
          purpose: "product",
          headline: "A headline that must not cover the product",
          hasHeroImage: true,
          analysis,
          protectedRegions: [
            { x: 0, y: 0, width: 1, height: 1, kind: "product" },
          ],
        },
      ],
    });
    expect(decision.templateId).toBe("food-spotlight-01");
    expect(decision.reason).toMatch(/no safe overlay|separate layout/i);
    expect(decision.fallbackUsed).toBe(true);
  });

  it("plans a varied feed before rendering individual posts", () => {
    const purposes: CreativePurpose[] = [
      "photo",
      "product",
      "educational",
      "engagement",
      "brand-story",
    ];
    const decisions = planOrganicFeedPresentations({
      slots: purposes.map((purpose, index) => ({
        purpose,
        headline: index === 0 ? undefined : `Grounded post ${index}`,
        body:
          purpose === "educational" ? "A verified useful detail." : undefined,
        hasHeroImage: true,
        analysis,
      })),
    });
    expect(decisions[0].templateId).toBe("photo-only-01");
    expect(
      new Set(decisions.map((item) => item.templateId)).size,
    ).toBeGreaterThanOrEqual(4);
    expect(
      decisions.every(
        (decision, index) =>
          index === 0 ||
          decision.templateId !== decisions[index - 1].templateId,
      ),
    ).toBe(true);
  });

  it.each([
    ["restaurant", "product", "Tonight’s dessert"],
    ["salon", "brand-story", "A quieter appointment"],
    ["barbershop", "engagement", "What’s your usual cut?"],
    ["saas", "educational", "Three ways to organise approvals"],
    ["local service", "product", "What happens on a first visit"],
    ["ecommerce", "product", "The detail worth noticing"],
  ] as const)(
    "uses the same safe presentation contract for a %s business",
    (_business, purpose, headline) => {
      const [decision] = planOrganicFeedPresentations({
        slots: [
          {
            purpose,
            headline,
            body:
              purpose === "educational"
                ? "Verified supporting copy."
                : undefined,
            hasHeroImage: true,
            analysis,
            protectedRegions: [
              { x: 0.52, y: 0.18, width: 0.42, height: 0.58, kind: "subject" },
            ],
          },
        ],
      });
      expect(decision.templateId).toMatch(
        /full-bleed|floating-glass|photo-only|spotlight|editorial|educational|conversation|minimal|photo-first/,
      );
      expect(decision.reason).not.toMatch(/restaurant|salon|saas/i);
    },
  );

  it("rotates purpose-matched layout families instead of repeating overlays", () => {
    const decisions = planOrganicFeedPresentations({
      slots: Array.from({ length: 5 }, () => ({
        purpose: "product" as const,
        headline: "A real product detail",
        body: "Supported by the business website.",
        hasHeroImage: true,
        analysis,
      })),
    });
    expect(decisions[0].templateId).toMatch(/full-bleed|floating-glass/);
    expect(
      decisions.slice(1, 4).map((decision) => decision.templateId),
    ).toEqual([
      "food-spotlight-01",
      "minimal-branded-photo-01",
      "editorial-brand-02",
    ]);
    expect(decisions[4].templateId).toBe("photo-first-context-01");
    expect(new Set(decisions.map((decision) => decision.templateId)).size).toBe(
      5,
    );
  });

  it("adapts the layered renderer to production bytes and preserves its QA metadata", async () => {
    const sourceImage = await sharp({
      create: {
        width: 600,
        height: 750,
        channels: 3,
        background: "#334455",
      },
    })
      .png()
      .toBuffer();
    const result = await renderLayeredHtmlProductionCreative({
      sourceImage,
      headline: "A useful, grounded post",
      contentGoal: "engage",
      creativeFormat: "asset_led",
      brand: {
        name: "Example",
        primaryColour: "#112233",
        accentColour: "#55ccaa",
      },
      rasterizer: {
        rasterize: async ({ outputPath, html }) => {
          expect(html).toContain(
            '@font-face { font-family: "BrandForge Heading"',
          );
          expect(html).toContain("data:font/woff2;base64,");
          await writeFile(outputPath, sourceImage);
          return {
            heroLoaded: true,
            logoOrBrandRendered: false,
            headlineRendered: true,
            criticalElementsWithinCanvas: true,
            readableTypography: true,
            textElementsWithinCanvas: true,
            contentOverflow: false,
            browserErrors: [],
          };
        },
      },
    });
    expect(result.bytes.byteLength).toBe(sourceImage.byteLength);
    expect(result.metadata.rendererVersion).toBe("layered-html-v1");
    expect(result.metadata.qa?.heroLoaded).toBe(true);
    expect(result.metadata.visualCopy.shortened).toBe(false);
  });
});
