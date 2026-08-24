import { describe, expect, it } from "vitest";

import { internalTemplateDefinitions } from "@/lib/templates/internal-template-definitions";
import { productionTemplateDefinitions } from "@/lib/templates/production-template-definitions";
import {
  qualifiedDefinitions,
  qualifyTemplateDefinitions,
} from "@/lib/templates/qualification";
import {
  selectOnboardingTypographyFallback,
  selectTemplate,
} from "@/lib/templates/selection";

const templates = qualifiedDefinitions(
  internalTemplateDefinitions,
  qualifyTemplateDefinitions(internalTemplateDefinitions),
);

const request = {
  category: "PRODUCT_SHOWCASE" as const,
  assetCount: 1,
  tone: "EDITORIAL" as const,
  format: "INSTAGRAM_PORTRAIT" as const,
  platform: "INSTAGRAM" as const,
};

describe("template selection", () => {
  it("selects a qualified exact-category template deterministically", () => {
    const first = selectTemplate(templates, request);
    const second = selectTemplate([...templates].reverse(), request);

    expect(first.template?.id).toBe("editorial-split");
    expect(second.template?.id).toBe(first.template?.id);
  });

  it("avoids recent templates before using a deterministic category fallback", () => {
    const result = selectTemplate(templates, {
      ...request,
      recentTemplateIds: ["editorial-split"],
    });

    expect(result.template?.id).toBe("product-stage");
    expect(result.reasonCodes).toContain("RECENT_TEMPLATE_AVOIDED");
    expect(result.reasonCodes).toContain("CATEGORY_FALLBACK");
  });

  it("prefers a metadata match and avoids a recently used visual family", () => {
    const result = selectTemplate(templates, {
      ...request,
      businessType: "SAAS",
      purpose: "feature_spotlight",
      marketingGoal: "education",
      visualStyleTags: ["professional"],
      availableAssetTypes: ["product_image", "app_screenshot"],
      recentTemplateFamilies: ["PRODUCT_SHOWCASE"],
    });

    expect(result.template?.id).toBe("product-stage");
    expect(result.reasonCodes).toContain("METADATA_PREFERRED");
    expect(result.reasonCodes).toContain("RECENT_FAMILY_AVOIDED");
  });

  it("only returns typography-compatible no-image templates when no asset is available", () => {
    const result = selectTemplate(templates, { ...request, assetCount: 0 });

    expect(result.template?.id).not.toBe("kinetic-type");
    expect(result.template?.requirements.supportsNoImage).toBe(true);
  });

  it("returns a stable reason when no compatible platform exists", () => {
    const result = selectTemplate(templates, {
      ...request,
      platform: "TIKTOK",
    });

    expect(result.template).toBeNull();
    expect(result.reasonCodes).toEqual(["NO_TEMPLATE_FOR_PLATFORM"]);
  });

  it("selects layouts by creative format after the strategy decision", () => {
    const result = selectTemplate(templates, {
      ...request,
      assetCount: 0,
      creativeFormat: "checklist",
    });

    expect(result.template).not.toBeNull();
    expect(result.template?.capabilities.supportedCreativeFormats).toContain(
      "checklist",
    );
  });

  it("does not force a user-selected template that cannot support the strategy", () => {
    const result = selectTemplate(templates, {
      ...request,
      assetCount: 0,
      creativeFormat: "checklist",
      requestedTemplateId: "editorial-split",
    });

    expect(result.template).toBeNull();
    expect(result.reasonCodes).toEqual(["REQUESTED_TEMPLATE_INCOMPATIBLE"]);
  });

  it("has a deterministic no-image fallback for an onboarding preview", () => {
    const productionTemplates = qualifiedDefinitions(
      productionTemplateDefinitions,
      qualifyTemplateDefinitions(productionTemplateDefinitions),
    );
    const result = selectOnboardingTypographyFallback(productionTemplates, {
      category: "PRODUCT_SHOWCASE",
      tone: "EDITORIAL",
      format: "INSTAGRAM_PORTRAIT",
      platform: "INSTAGRAM",
    });

    expect(result.template).not.toBeNull();
    expect(result.template?.requirements.supportsNoImage).toBe(true);
    expect(result.template?.capabilities.supportedCreativeFormats).toContain(
      "typography",
    );
  });
});
