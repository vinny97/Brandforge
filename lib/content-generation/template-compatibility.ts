import type {
  AssetRole,
  ContentConcept,
  TemplateCompatibilityResult,
} from "./types";

export type TemplateCandidate = {
  id: string;
  family?: string;
  category?: string;
  supportedFormats?: string[];
  supportedAssetRoles?: AssetRole[];
  requiresAssets?: boolean;
  maxHeadlineLength?: number;
};

const familyRoleHints: Record<string, AssetRole[]> = {
  "product-spotlight": ["HERO_PRODUCT", "LOGO"],
  product_showcase: ["HERO_PRODUCT", "LOGO"],
  "bold-headline": ["SUPPORTING_IMAGE"],
  "educational-tip": ["SUPPORTING_IMAGE", "LOGO"],
  educational_checklist: ["SUPPORTING_IMAGE"],
  screenshot_walkthrough: ["APP_SCREENSHOT", "UI_SCREENSHOT"],
  testimonial_review: ["TESTIMONIAL", "CUSTOMER_PHOTO"],
  offer_sale: ["HERO_PRODUCT", "PROOF_BADGE"],
  typography_insight: [],
  service_spotlight: ["SUPPORTING_IMAGE", "LOCATION_PHOTO"],
};

/**
 * Compatibility between a concept and existing BrandForge templates.
 * Does not introduce a second template system.
 */
export function checkTemplateCompatibility(input: {
  concept: ContentConcept;
  templates: TemplateCandidate[];
}): TemplateCompatibilityResult[] {
  const format = input.concept.format.toUpperCase();
  return input.templates
    .map((template) => {
      const rejectionReasons: string[] = [];
      const supportedFormats = (template.supportedFormats ?? ["IMAGE", "CAROUSEL"]).map(
        (item) => item.toUpperCase(),
      );
      const formatCompatible =
        supportedFormats.length === 0 ||
        supportedFormats.some(
          (item) =>
            item.includes(format) ||
            format.includes(item) ||
            item === "AUTO" ||
            item === "IMAGE",
        );
      if (!formatCompatible)
        rejectionReasons.push("Template does not support this format.");

      const family = template.family ?? input.concept.templateFamily ?? "";
      const supportedRoles =
        template.supportedAssetRoles ?? familyRoleHints[family] ?? ["SUPPORTING_IMAGE"];
      const required = input.concept.requiredAssetRoles;
      const requiredSlotsSupported =
        required.length === 0 ||
        required.every(
          (role) =>
            supportedRoles.includes(role) ||
            supportedRoles.includes("SUPPORTING_IMAGE") ||
            supportedRoles.length === 0,
        );
      if (!requiredSlotsSupported)
        rejectionReasons.push("Template cannot host the required asset slots.");

      const copyFits =
        !template.maxHeadlineLength ||
        input.concept.hook.length <= template.maxHeadlineLength;
      if (!copyFits) rejectionReasons.push("Headline exceeds template limit.");

      const brandCompatible = true;
      const assignedCount = input.concept.assignedAssetIds?.length ?? 0;
      const assetCompatible =
        !template.requiresAssets ||
        assignedCount > 0 ||
        input.concept.mediaStrategy === "TYPOGRAPHY_ONLY" ||
        input.concept.mediaStrategy === "AI_GENERATED";
      if (!assetCompatible)
        rejectionReasons.push("No compatible assets assigned for this template.");

      let score = 0;
      if (formatCompatible) score += 0.25;
      if (requiredSlotsSupported) score += 0.25;
      if (copyFits) score += 0.15;
      if (brandCompatible) score += 0.15;
      if (assetCompatible) score += 0.2;
      if (
        family &&
        input.concept.templateFamily &&
        family === input.concept.templateFamily
      )
        score += 0.1;

      return {
        conceptId: input.concept.id,
        templateId: template.id,
        templateFamily: family || undefined,
        formatCompatible,
        requiredSlotsSupported,
        copyFits,
        brandCompatible,
        assetCompatible,
        score: Math.min(1, score),
        rejectionReasons,
      } satisfies TemplateCompatibilityResult;
    })
    .sort((left, right) => right.score - left.score);
}

export function bestCompatibleTemplate(input: {
  concept: ContentConcept;
  templates: TemplateCandidate[];
}): TemplateCompatibilityResult | null {
  const ranked = checkTemplateCompatibility(input).filter(
    (item) => item.rejectionReasons.length === 0,
  );
  return ranked[0] ?? null;
}
