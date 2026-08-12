import { describe, expect, it } from "vitest";

import {
  getOnboardingRenderCoverage,
  resolveOnboardingRenderPath,
} from "@/lib/onboarding/render-coverage";
import { productionTemplateDefinitions } from "@/lib/templates/production-template-definitions";

describe("onboarding render coverage", () => {
  it("has a deterministic safe path for every onboarding strategy", () => {
    const strategies = [
      "asset_led",
      "product_screenshot",
      "before_after",
      "process",
      "checklist",
      "comparison",
      "typography",
    ] as const;
    const coverage = getOnboardingRenderCoverage();
    expect(coverage.map((item) => item.strategy)).toEqual(strategies);
    for (const strategy of strategies) {
      const row = coverage.find((item) => item.strategy === strategy)!;
      const path = resolveOnboardingRenderPath({
        strategy,
        hasRequiredAssets: row.requiresRealAsset,
      });
      expect([
        "INTERNAL_TEMPLATE",
        "PHOTO_ONLY",
        "STRUCTURED_RENDER",
      ]).toContain(path.route);
      expect(path.resolvedStrategy).toBeTruthy();
    }
  });

  it("only selects explicitly approved internal templates", () => {
    const draftOnly = productionTemplateDefinitions.map((template) => ({
      ...template,
      status: "DRAFT" as const,
    }));
    const path = resolveOnboardingRenderPath({
      strategy: "checklist",
      hasRequiredAssets: false,
      templates: draftOnly,
    });
    expect(path.route).toBe("STRUCTURED_RENDER");
    expect(path.resolvedStrategy).toBe("typography");
    expect(path.templateId).toBeUndefined();
  });

  it("falls back deterministically when the catalogue is incomplete", () => {
    expect(
      resolveOnboardingRenderPath({
        strategy: "asset_led",
        hasRequiredAssets: true,
        templates: [],
      }),
    ).toMatchObject({ route: "PHOTO_ONLY", resolvedStrategy: "asset_led" });
    expect(
      resolveOnboardingRenderPath({
        strategy: "product_screenshot",
        hasRequiredAssets: true,
        templates: [],
      }),
    ).toMatchObject({ route: "PHOTO_ONLY", resolvedStrategy: "asset_led" });
    expect(
      resolveOnboardingRenderPath({
        strategy: "comparison",
        hasRequiredAssets: false,
        templates: [],
      }),
    ).toMatchObject({
      route: "STRUCTURED_RENDER",
      resolvedStrategy: "process",
    });
    expect(
      resolveOnboardingRenderPath({
        strategy: "before_after",
        hasRequiredAssets: false,
        templates: [],
      }),
    ).toMatchObject({
      route: "STRUCTURED_RENDER",
      resolvedStrategy: "process",
    });
  });

  it("reports RendrKit QA candidates without exposing them as production routes", () => {
    const coverage = getOnboardingRenderCoverage();
    expect(
      coverage.some(
        (row) => row.currentlyQualifiedRendrKitTemplates.length > 0,
      ),
    ).toBe(true);
    for (const row of coverage) {
      const path = resolveOnboardingRenderPath({
        strategy: row.strategy,
        hasRequiredAssets: row.requiresRealAsset,
      });
      expect(path.templateId ?? "").not.toMatch(/rendr|app-screenshot/i);
    }
  });
});
