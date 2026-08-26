import type { OutputFormat } from "@/lib/domain/types";
import type { SocialProvider } from "@/lib/social/capability-types";

import {
  isTemplateAvailable,
  supportsFormat,
  supportsCreativeFormat,
  type CreativeTemplateDefinition,
  type CreativeContext,
  type TemplateAssetType,
  type TemplateBusinessType,
  type TemplateCategory,
  type TemplateMarketingGoal,
  type TemplatePurpose,
  type TemplateTone,
} from "./contract";
import type { CreativeFormat } from "@/lib/creatives/strategy/types";

export const TEMPLATE_SELECTION_REASON_CODES = [
  "NO_QUALIFIED_TEMPLATES",
  "NO_TEMPLATE_FOR_FORMAT",
  "NO_TEMPLATE_FOR_PLATFORM",
  "NO_TEMPLATE_FOR_TONE",
  "NO_TEMPLATE_FOR_ASSET_COUNT",
  "NO_TEMPLATE_FOR_CREATIVE_FORMAT",
  "NO_TEMPLATE_FOR_ASPECT_RATIO",
  "NO_TEMPLATE_FOR_ANNOTATIONS",
  "NO_TEMPLATE_FOR_SLIDE_COUNT",
  "REQUESTED_TEMPLATE_INCOMPATIBLE",
  "USER_SELECTED_TEMPLATE",
  "CATEGORY_FALLBACK",
  "METADATA_PREFERRED",
  "RECENT_TEMPLATE_AVOIDED",
  "RECENT_FAMILY_AVOIDED",
] as const;
export type TemplateSelectionReasonCode =
  (typeof TEMPLATE_SELECTION_REASON_CODES)[number];

export type TemplateSelectionRequest = {
  category: TemplateCategory;
  assetCount: number;
  tone: TemplateTone;
  format: OutputFormat;
  platform: SocialProvider;
  creativeFormat?: CreativeFormat;
  sourceAspectRatio?: string;
  requiresAnnotations?: boolean;
  slideCount?: number;
  requestedTemplateId?: string;
  recentTemplateIds?: string[];
  recentTemplateFamilies?: string[];
  businessType?: TemplateBusinessType;
  purpose?: TemplatePurpose;
  marketingGoal?: TemplateMarketingGoal;
  visualStyleTags?: string[];
  availableAssetTypes?: TemplateAssetType[];
  creativeContext?: CreativeContext;
  hasPromotionEvidence?: boolean;
};

export type TemplateSelectionResult = {
  template: CreativeTemplateDefinition | null;
  reasonCodes: TemplateSelectionReasonCode[];
  consideredTemplateIds: string[];
};

const categoryFamilies: Partial<Record<TemplateCategory, TemplateCategory[]>> =
  {
    PRODUCT_SHOWCASE: ["FEATURE_SPOTLIGHT", "NEW_PRODUCT", "MENU_ITEM"],
    SERVICE_SHOWCASE: ["NEW_SERVICE", "FEATURE_SPOTLIGHT"],
    OFFER: ["CALL_TO_ACTION", "ANNOUNCEMENT"],
    ANNOUNCEMENT: ["NEW_PRODUCT", "NEW_SERVICE", "CALL_TO_ACTION"],
    TESTIMONIAL: ["CUSTOMER_RESULT", "QUOTE"],
    CUSTOMER_RESULT: ["TESTIMONIAL", "QUOTE"],
    EDUCATIONAL_TIP: ["LIST", "FEATURE_SPOTLIGHT"],
    LIST: ["EDUCATIONAL_TIP", "FEATURE_SPOTLIGHT"],
    QUOTE: ["FOUNDER_INSIGHT", "TESTIMONIAL"],
    FOUNDER_INSIGHT: ["QUOTE", "EDUCATIONAL_TIP"],
  };

function categoryScore(
  template: CreativeTemplateDefinition,
  requested: TemplateCategory,
) {
  if (template.category === requested) return 0;
  const family = categoryFamilies[requested] ?? [];
  const index = family.indexOf(template.category);
  return index < 0 ? 2 : index + 1;
}

function supportsAssetCount(
  template: CreativeTemplateDefinition,
  assetCount: number,
) {
  if (assetCount === 0) return template.requirements.supportsNoImage;
  return (
    assetCount >= template.requirements.minImages &&
    assetCount <= template.requirements.maxImages
  );
}

function supportsAvailableAssets(
  template: CreativeTemplateDefinition,
  available: TemplateAssetType[] | undefined,
) {
  if (!available) return true;
  return template.metadata.assetRequirements.required.every(
    (asset) => asset === "no_image_required" || available.includes(asset),
  );
}

function metadataScore(
  template: CreativeTemplateDefinition,
  request: TemplateSelectionRequest,
) {
  let score = 0;
  if (
    request.businessType &&
    !template.metadata.businessTypes.includes(request.businessType)
  )
    score += 4;
  if (request.purpose && !template.metadata.purposes.includes(request.purpose))
    score += 3;
  if (
    request.marketingGoal &&
    !template.metadata.goals.includes(request.marketingGoal)
  )
    score += 2;
  if (
    request.visualStyleTags?.length &&
    !request.visualStyleTags.some((tag) =>
      template.metadata.visualStyleTags.includes(tag),
    )
  )
    score += 1;
  const context = request.creativeContext ?? "ORGANIC_SOCIAL";
  const metadata = template.metadata;
  if (metadata.creativeContext === "PAID_AD" && context === "ORGANIC_SOCIAL")
    score += 100;
  if (context === "PROMOTIONAL_SOCIAL" && !request.hasPromotionEvidence)
    score += 100;
  if (metadata.creativeContext && metadata.creativeContext !== context)
    score += 8;
  if (context === "ORGANIC_SOCIAL")
    score +=
      (1 - (metadata.organicSocialSuitabilityScore ?? 0.5)) * 10 +
      (1 - (metadata.feedNaturalnessScore ?? 0.5)) * 4;
  return score;
}

/**
 * Selects only pre-qualified definitions. Tie-breaking is intentionally lexical
 * so the same input produces the same template on every worker and retry.
 */
export function selectTemplate(
  templates: readonly CreativeTemplateDefinition[],
  request: TemplateSelectionRequest,
): TemplateSelectionResult {
  const reasonCodes: TemplateSelectionReasonCode[] = [];
  const requestedContext = request.creativeContext ?? "ORGANIC_SOCIAL";
  const qualified = templates.filter(
    (template) =>
      isTemplateAvailable(template) &&
      // Paid-ad designs are never normal organic-autopilot candidates, and
      // promotional layouts require factual offer/launch evidence.
      !(
        requestedContext === "ORGANIC_SOCIAL" &&
        template.metadata.creativeContext === "PAID_AD"
      ) &&
      !(
        requestedContext === "PROMOTIONAL_SOCIAL" &&
        !request.hasPromotionEvidence
      ),
  );
  if (!qualified.length)
    return {
      template: null,
      reasonCodes: ["NO_QUALIFIED_TEMPLATES"],
      consideredTemplateIds: [],
    };

  const formatCompatible = qualified.filter((template) =>
    template.supportedFormats.includes(request.format),
  );
  if (!formatCompatible.length)
    return {
      template: null,
      reasonCodes: ["NO_TEMPLATE_FOR_FORMAT"],
      consideredTemplateIds: qualified.map((template) => template.id),
    };
  const platformCompatible = formatCompatible.filter((template) =>
    supportsFormat(template, request.format, request.platform),
  );
  if (!platformCompatible.length)
    return {
      template: null,
      reasonCodes: ["NO_TEMPLATE_FOR_PLATFORM"],
      consideredTemplateIds: formatCompatible.map((template) => template.id),
    };
  const toneCompatible = platformCompatible.filter((template) =>
    template.supportedTones.includes(request.tone),
  );
  if (!toneCompatible.length)
    return {
      template: null,
      reasonCodes: ["NO_TEMPLATE_FOR_TONE"],
      consideredTemplateIds: platformCompatible.map((template) => template.id),
    };
  const assetCompatible = toneCompatible.filter(
    (template) =>
      supportsAssetCount(template, request.assetCount) &&
      supportsAvailableAssets(template, request.availableAssetTypes),
  );
  if (!assetCompatible.length)
    return {
      template: null,
      reasonCodes: ["NO_TEMPLATE_FOR_ASSET_COUNT"],
      consideredTemplateIds: toneCompatible.map((template) => template.id),
    };

  const creativeFormatCompatible = assetCompatible.filter(
    (template) =>
      !request.creativeFormat ||
      supportsCreativeFormat(template, request.creativeFormat),
  );
  if (!creativeFormatCompatible.length)
    return {
      template: null,
      reasonCodes: ["NO_TEMPLATE_FOR_CREATIVE_FORMAT"],
      consideredTemplateIds: assetCompatible.map((template) => template.id),
    };
  const aspectCompatible = creativeFormatCompatible.filter(
    (template) =>
      !request.sourceAspectRatio ||
      template.capabilities.supportedAspectRatios.includes(
        request.sourceAspectRatio,
      ),
  );
  if (!aspectCompatible.length)
    return {
      template: null,
      reasonCodes: ["NO_TEMPLATE_FOR_ASPECT_RATIO"],
      consideredTemplateIds: creativeFormatCompatible.map(
        (template) => template.id,
      ),
    };
  const annotationCompatible = aspectCompatible.filter(
    (template) =>
      !request.requiresAnnotations || template.capabilities.supportsAnnotations,
  );
  if (!annotationCompatible.length)
    return {
      template: null,
      reasonCodes: ["NO_TEMPLATE_FOR_ANNOTATIONS"],
      consideredTemplateIds: aspectCompatible.map((template) => template.id),
    };
  const slideCompatible = annotationCompatible.filter(
    (template) =>
      !request.slideCount ||
      (template.capabilities.supportsCarousel &&
        template.capabilities.supportedSlideCounts?.includes(
          request.slideCount,
        )),
  );
  if (!slideCompatible.length)
    return {
      template: null,
      reasonCodes: ["NO_TEMPLATE_FOR_SLIDE_COUNT"],
      consideredTemplateIds: annotationCompatible.map(
        (template) => template.id,
      ),
    };

  if (request.requestedTemplateId) {
    const requested = qualified.find(
      (template) => template.id === request.requestedTemplateId,
    );
    if (
      !requested ||
      !slideCompatible.some((template) => template.id === requested.id)
    )
      return {
        template: null,
        reasonCodes: ["REQUESTED_TEMPLATE_INCOMPATIBLE"],
        consideredTemplateIds: slideCompatible
          .map((template) => template.id)
          .sort(),
      };
    return {
      template: requested,
      reasonCodes: ["USER_SELECTED_TEMPLATE"],
      consideredTemplateIds: slideCompatible
        .map((template) => template.id)
        .sort(),
    };
  }

  const recent = new Set(request.recentTemplateIds ?? []);
  const withoutRecent = slideCompatible.filter(
    (template) => !recent.has(template.id),
  );
  const withoutRecentFamilies = withoutRecent.filter(
    (template) =>
      !request.recentTemplateFamilies?.includes(template.metadata.family),
  );
  const candidates = withoutRecentFamilies.length
    ? withoutRecentFamilies
    : withoutRecent.length
      ? withoutRecent
      : slideCompatible;
  if (withoutRecent.length !== slideCompatible.length)
    reasonCodes.push("RECENT_TEMPLATE_AVOIDED");
  if (withoutRecentFamilies.length !== withoutRecent.length)
    reasonCodes.push("RECENT_FAMILY_AVOIDED");
  const selected = [...candidates].sort(
    (left, right) =>
      metadataScore(left, request) - metadataScore(right, request) ||
      categoryScore(left, request.category) -
        categoryScore(right, request.category) ||
      left.id.localeCompare(right.id),
  )[0]!;
  if (
    metadataScore(selected, request) === 0 &&
    (request.businessType ||
      request.purpose ||
      request.marketingGoal ||
      request.visualStyleTags?.length)
  )
    reasonCodes.push("METADATA_PREFERRED");
  if (categoryScore(selected, request.category) > 0)
    reasonCodes.push("CATEGORY_FALLBACK");
  return {
    template: selected,
    reasonCodes,
    consideredTemplateIds: slideCompatible
      .map((template) => template.id)
      .sort(),
  };
}

/**
 * A safe last resort for onboarding previews. It deliberately removes the
 * image requirement and uses an approved typography layout, so an otherwise
 * valid preview never fails simply because a scanned image has no compatible
 * template.
 */
export function selectOnboardingTypographyFallback(
  templates: readonly CreativeTemplateDefinition[],
  request: Omit<TemplateSelectionRequest, "assetCount" | "creativeFormat">,
): TemplateSelectionResult {
  return selectTemplate(templates, {
    ...request,
    assetCount: 0,
    creativeFormat: "typography",
  });
}

/**
 * Final template ladder for an onboarding AI supporting visual.
 * The generated image remains usable in a normal asset-led layout when the
 * catalogue has no dedicated AI layout. If image layouts are also unavailable,
 * a no-image typography render still lets onboarding complete safely.
 */
export function selectOnboardingAiVisualFallback(
  templates: readonly CreativeTemplateDefinition[],
  request: Omit<
    TemplateSelectionRequest,
    "assetCount" | "creativeFormat" | "requestedTemplateId"
  >,
): {
  template: CreativeTemplateDefinition | null;
  fallbackType: "ASSET_LED_TEMPLATE" | "TYPOGRAPHY_TEMPLATE" | null;
  useGeneratedImage: boolean;
} {
  const assetLed = selectTemplate(templates, {
    ...request,
    assetCount: 1,
    creativeFormat: "asset_led",
  }).template;
  if (assetLed)
    return {
      template: assetLed,
      fallbackType: "ASSET_LED_TEMPLATE",
      useGeneratedImage: true,
    };

  const typography = selectOnboardingTypographyFallback(templates, request)
    .template;
  if (typography)
    return {
      template: typography,
      fallbackType: "TYPOGRAPHY_TEMPLATE",
      useGeneratedImage: false,
    };

  return { template: null, fallbackType: null, useGeneratedImage: false };
}
