import { describe, expect, it } from "vitest";

import { productionTemplateDefinitions } from "@/lib/templates/production-template-definitions";
import {
  qualifiedDefinitions,
  qualifyTemplateDefinitions,
} from "@/lib/templates/qualification";
import { selectOnboardingAiVisualFallback } from "@/lib/templates/selection";

const templates = qualifiedDefinitions(
  productionTemplateDefinitions,
  qualifyTemplateDefinitions(productionTemplateDefinitions),
);

const request = {
  category: "PRODUCT_SHOWCASE" as const,
  tone: "EDITORIAL" as const,
  format: "INSTAGRAM_PORTRAIT" as const,
  platform: "INSTAGRAM" as const,
};

describe("onboarding AI visual template fallback", () => {
  it("reuses the generated image in an asset-led template", () => {
    const result = selectOnboardingAiVisualFallback(templates, request);

    expect(result.template).not.toBeNull();
    expect(result.fallbackType).toBe("ASSET_LED_TEMPLATE");
    expect(result.useGeneratedImage).toBe(true);
    expect(result.template?.capabilities.supportedCreativeFormats).toContain(
      "asset_led",
    );
  });

  it("uses typography if no asset-led layout is available", () => {
    const withoutAssetLed = templates.filter(
      (template) =>
        !template.capabilities.supportedCreativeFormats.includes("asset_led"),
    );
    const result = selectOnboardingAiVisualFallback(withoutAssetLed, request);

    expect(result.template).not.toBeNull();
    expect(result.fallbackType).toBe("TYPOGRAPHY_TEMPLATE");
    expect(result.useGeneratedImage).toBe(false);
    expect(result.template?.requirements.supportsNoImage).toBe(true);
  });
});
