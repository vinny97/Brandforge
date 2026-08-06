import { describe, expect, it } from "vitest";
import {
  buildPreviewContent,
  inferBusinessModelFromProfile,
  previewBusinessType,
  previewBusinessTypeFromModel,
  rankPreviewItems,
} from "@/lib/onboarding/preview-content";
import { previewVisualVarietyForModel } from "@/lib/onboarding/preview-visual-variety";

describe("onboarding preview content", () => {
  it("uses one shared business model classifier for SaaS", () => {
    const model = inferBusinessModelFromProfile({
      name: "Pulseboard",
      industry: "SaaS",
      description: "A workspace for campaign teams to plan launches.",
    });
    expect(model).toBe("saas");
    expect(previewBusinessTypeFromModel(model)).toBe("SAAS");
    expect(
      previewBusinessType({
        industry: "SaaS",
        description: "A workspace for campaign teams to plan launches.",
      }),
    ).toBe("SAAS");
  });

  it("routes SaaS content and selects a varied free preview", () => {
    const plan = buildPreviewContent({
      name: "Pulseboard",
      industry: "SaaS",
      shortDescription: "A workspace for campaign teams to plan launches.",
      targetAudience: "lean marketing teams",
      offerings: ["Campaign workspace"],
      cta: "See the workspace",
    });
    const ranked = rankPreviewItems(plan.items);
    const free = ranked.filter((item) => item.accessState === "FREE_PREVIEW");

    expect(plan.businessType).toBe("SAAS");
    expect(plan.businessModel).toBe("saas");
    expect(ranked).toHaveLength(12);
    expect(free).toHaveLength(3);
    // Distinct content roles + distinct creative formats.
    expect(new Set(free.map((item) => item.premiumRole)).size).toBe(3);
    expect(new Set(free.map((item) => item.creativeFormat)).size).toBe(3);
    // SaaS free trio: screenshot + text carousel + comparison (no AI invent).
    expect(free.map((item) => item.creativeFormat)).toEqual([
      "product_screenshot",
      "checklist",
      "comparison",
    ]);
    expect(free.every((item) => item.allowAiBackground === false)).toBe(true);
  });

  it("classifies local plumbing as local_service via shared model", () => {
    expect(
      inferBusinessModelFromProfile({
        industry: "Local plumbing service",
        description: "Emergency boiler repairs across the city.",
      }),
    ).toBe("local_service");
    expect(
      previewBusinessType({ industry: "Local plumbing service" }),
    ).toBe("LOCAL_SERVICE");
  });

  it("keeps free previews useful when locked content is disabled", () => {
    const plan = buildPreviewContent({
      name: "Pulseboard",
      industry: "SaaS",
      offerings: ["Campaign workspace"],
      includeLocked: false,
    });

    expect(plan.items).toHaveLength(3);
    expect(
      plan.items.every((item) => item.accessState === "FREE_PREVIEW"),
    ).toBe(true);
  });

  it("guarantees three distinct visual treatments per client type", () => {
    for (const model of [
      "saas",
      "ecommerce",
      "health_wellness",
      "local_service",
      "hospitality",
    ] as const) {
      const slots = previewVisualVarietyForModel(model);
      expect(slots).toHaveLength(3);
      expect(new Set(slots.map((slot) => slot.creativeFormat)).size).toBe(3);
      expect(new Set(slots.map((slot) => slot.role)).size).toBe(3);
    }

    const saas = previewVisualVarietyForModel("saas");
    expect(saas[0]?.creativeFormat).toBe("product_screenshot");
    expect(saas[0]?.allowAiBackground).toBe(false);
    expect(saas[1]?.postFormat).toBe("CAROUSEL");
    expect(saas[1]?.allowAiBackground).toBe(false);

    const salon = previewVisualVarietyForModel("health_wellness");
    expect(salon[0]?.preferRealAsset).toBe(true);
    expect(salon[1]?.postFormat).toBe("CAROUSEL");

    const ecom = previewVisualVarietyForModel("ecommerce");
    expect(ecom[0]?.creativeFormat).toBe("asset_led");
    expect(ecom[1]?.creativeFormat).toBe("carousel_story");
  });
});
