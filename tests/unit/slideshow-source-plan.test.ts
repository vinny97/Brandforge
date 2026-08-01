import { describe, expect, it } from "vitest";
import { createTikTokSlideshowStrategy } from "@/lib/creatives/tiktok-slideshow/generate-strategy";
import { createSlideshowSourcePlan } from "@/lib/creatives/tiktok-slideshow/source-plan";

describe("slideshow-wide source planning", () => {
  const strategy = createTikTokSlideshowStrategy({
    brandName: "BrandForge",
    objective: "Explain five practical content planning tips",
    requestedSlideCount: 6,
  });

  it("creates the recommended six-slide mixes", () => {
    expect(
      createSlideshowSourcePlan({
        strategy,
        effectivePreference: "real_assets",
        stockAllowed: true,
        aiAllowed: false,
        approvedRealAssetCount: 6,
      }).targetMix,
    ).toEqual({
      realBusinessSources: 4,
      structuredVisuals: 1,
      licensedStock: 0,
      aiSupportingVisuals: 0,
      intentionalTypography: 1,
    });
    expect(
      createSlideshowSourcePlan({
        strategy,
        effectivePreference: "balanced",
        stockAllowed: true,
        aiAllowed: false,
        approvedRealAssetCount: 4,
      }).targetMix,
    ).toEqual({
      realBusinessSources: 3,
      structuredVisuals: 1,
      licensedStock: 1,
      aiSupportingVisuals: 0,
      intentionalTypography: 1,
    });
    expect(
      createSlideshowSourcePlan({
        strategy,
        effectivePreference: "general_images",
        stockAllowed: true,
        aiAllowed: false,
        approvedRealAssetCount: 2,
      }).targetMix,
    ).toEqual({
      realBusinessSources: 2,
      structuredVisuals: 1,
      licensedStock: 2,
      aiSupportingVisuals: 0,
      intentionalTypography: 1,
    });
  });

  it("forces genuine sources on a product demonstration even in general-images mode", () => {
    const productStrategy = createTikTokSlideshowStrategy({
      brandName: "BrandForge",
      objective: "Product feature walkthrough",
      hasProductScreenshots: true,
    });
    const plan = createSlideshowSourcePlan({
      strategy: productStrategy,
      effectivePreference: "general_images",
      stockAllowed: true,
      aiAllowed: true,
      approvedRealAssetCount: 4,
      screenshotAvailable: true,
    });
    const demonstration = plan.slideAssignments.find(
      (slide) =>
        productStrategy.slides[slide.slideIndex]?.role === "demonstration",
    )!;
    expect(demonstration.evidenceRequired).toBe(true);
    expect(demonstration.preferredSourceTypes[0]).toBe("product_screenshot");
    expect(demonstration.preferredSourceTypes).not.toContain("licensed_stock");
    expect(demonstration.preferredSourceTypes).not.toContain(
      "ai_supporting_visual",
    );
  });

  it("blocks unsupported evidence instead of disguising it with stock", () => {
    const productStrategy = createTikTokSlideshowStrategy({
      brandName: "BrandForge",
      objective: "Product feature walkthrough",
      hasProductScreenshots: true,
    });
    const plan = createSlideshowSourcePlan({
      strategy: productStrategy,
      effectivePreference: "general_images",
      stockAllowed: true,
      aiAllowed: false,
      approvedRealAssetCount: 0,
      screenshotAvailable: false,
    });
    expect(plan.blockedEvidenceSlides.length).toBeGreaterThan(0);
    expect(plan.assetGuidance).toContain("cannot replace it");
  });

  it("redistributes disabled stock and never plans more than one typography slide", () => {
    const plan = createSlideshowSourcePlan({
      strategy,
      effectivePreference: "general_images",
      stockAllowed: false,
      aiAllowed: false,
      approvedRealAssetCount: 3,
    });
    expect(plan.targetMix.licensedStock).toBe(0);
    expect(plan.targetMix.intentionalTypography).toBeLessThanOrEqual(1);
    expect(
      Object.values(plan.targetMix).reduce((sum, value) => sum + value, 0),
    ).toBe(strategy.slideCount);
  });

  it("does not assign every slide to unrelated stock imagery", () => {
    const plan = createSlideshowSourcePlan({
      strategy,
      effectivePreference: "general_images",
      stockAllowed: true,
      aiAllowed: false,
      approvedRealAssetCount: 3,
    });
    const stockFirst = plan.slideAssignments.filter(
      (slide) => slide.preferredSourceTypes[0] === "licensed_stock",
    );
    expect(stockFirst.length).toBeLessThan(strategy.slideCount / 2);
  });
});
