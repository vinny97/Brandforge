import { describe, expect, it } from "vitest";

import {
  getOnboardingRenderCoverage,
  resolveOnboardingRenderPath,
} from "@/lib/onboarding/render-coverage";
import { productionTemplateDefinitions } from "@/lib/templates/production-template-definitions";
import { businessModels } from "@/lib/content-intelligence/types";
import { previewVisualVarietyForModel } from "@/lib/onboarding/preview-visual-variety";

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

  it("never routes a missing real asset to an impossible photo-only render", () => {
    for (const strategy of [
      "asset_led",
      "product_screenshot",
      "before_after",
    ] as const) {
      const path = resolveOnboardingRenderPath({
        strategy,
        hasRequiredAssets: false,
      });
      expect(path.route).toBe("STRUCTURED_RENDER");
      expect(path.fallbackReason).toBe("MISSING_REQUIRED_REAL_ASSET");
    }
  });

  it("does not count an approved but runtime-disqualified template", () => {
    const valid = productionTemplateDefinitions.find(
      (template) => template.metadata.family === "CHECKLIST_CLEAN",
    )!;
    const untrusted = {
      ...valid,
      layout: {
        ...valid.layout,
        definitionPath: "lib/templates/unreviewed-template-definitions.ts",
      },
    };
    const path = resolveOnboardingRenderPath({
      strategy: "checklist",
      hasRequiredAssets: false,
      templates: [untrusted],
    });
    expect(path.route).toBe("STRUCTURED_RENDER");
    expect(path.templateId).toBeUndefined();
    expect(path.fallbackReason).toBe("NO_APPROVED_COMPATIBLE_TEMPLATE");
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

  it("gives every business model two renderable previews even with no usable images", () => {
    for (const businessModel of businessModels) {
      const previewPair = previewVisualVarietyForModel(businessModel, {
        hasScreenshot: false,
        hasProductOrServicePhoto: false,
        hasBeforeAfter: false,
        hasVerifiedTestimonial: false,
        hasAnyApprovedAsset: false,
      }).slice(0, 2);

      expect(previewPair).toHaveLength(2);
      for (const slot of previewPair) {
        expect([
          "process",
          "checklist",
          "comparison",
          "typography",
        ]).toContain(slot.creativeFormat);
        const path = resolveOnboardingRenderPath({
          strategy: slot.creativeFormat as
            | "process"
            | "checklist"
            | "comparison"
            | "typography",
          hasRequiredAssets: false,
        });
        expect(path.route).not.toBe("PHOTO_ONLY");
      }
    }
  });

  it("keeps rich-evidence preview choices on a qualified or deterministic path", () => {
    for (const businessModel of businessModels) {
      const previewPair = previewVisualVarietyForModel(businessModel, {
        hasScreenshot: true,
        hasProductOrServicePhoto: true,
        hasBeforeAfter: true,
        hasVerifiedTestimonial: true,
        hasAnyApprovedAsset: true,
      }).slice(0, 2);

      for (const slot of previewPair) {
        // Carousel stories are intentionally normalised by the production
        // format policy to a deterministic checklist treatment.
        const strategy =
          slot.creativeFormat === "carousel_story"
            ? "checklist"
            : slot.creativeFormat;
        expect([
          "asset_led",
          "product_screenshot",
          "before_after",
          "process",
          "checklist",
          "comparison",
          "typography",
        ]).toContain(strategy);
        const path = resolveOnboardingRenderPath({
          strategy: strategy as Parameters<
            typeof resolveOnboardingRenderPath
          >[0]["strategy"],
          hasRequiredAssets: true,
        });
        expect([
          "INTERNAL_TEMPLATE",
          "PHOTO_ONLY",
          "STRUCTURED_RENDER",
        ]).toContain(path.route);
      }
    }
  });
});
