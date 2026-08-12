import { z } from "zod";
import { outputFormats, type OutputFormat } from "@/lib/domain/types";
import {
  SOCIAL_PROVIDERS,
  type SocialProvider,
} from "@/lib/social/capability-types";
import {
  CREATIVE_FORMATS,
  type CreativeFormat,
} from "@/lib/creatives/strategy/types";

export const TEMPLATE_CATEGORIES = [
  "PRODUCT_SHOWCASE",
  "SERVICE_SHOWCASE",
  "BEFORE_AFTER",
  "OFFER",
  "ANNOUNCEMENT",
  "EVENT",
  "TESTIMONIAL",
  "CUSTOMER_RESULT",
  "EDUCATIONAL_TIP",
  "LIST",
  "FEATURE_SPOTLIGHT",
  "MENU_ITEM",
  "NEW_PRODUCT",
  "NEW_SERVICE",
  "FOUNDER_INSIGHT",
  "QUOTE",
  "SCREENSHOT_SHOWCASE",
  "NO_IMAGE_EDITORIAL",
  "SEASONAL",
  "CALL_TO_ACTION",
] as const;
export type TemplateCategory = (typeof TEMPLATE_CATEGORIES)[number];

export const TEMPLATE_TONES = [
  "PREMIUM",
  "BOLD",
  "CALM",
  "PLAYFUL",
  "EDITORIAL",
] as const;
export type TemplateTone = (typeof TEMPLATE_TONES)[number];

/** Templates advance only through an explicit human-reviewed release path. */
export const TEMPLATE_STATUSES = [
  "DRAFT",
  "QA",
  "APPROVED",
  "ONBOARDING_APPROVED",
  "DISABLED",
  /** Legacy persisted value. New templates must use QA or APPROVED instead. */
  "QUALIFIED",
] as const;
export type TemplateStatus = (typeof TEMPLATE_STATUSES)[number];

export const CREATIVE_CONTEXTS = [
  "ORGANIC_SOCIAL",
  "PROMOTIONAL_SOCIAL",
  "PAID_AD",
] as const;
export type CreativeContext = (typeof CREATIVE_CONTEXTS)[number];

export const COMMERCIAL_INTENSITIES = [
  "NONE",
  "LOW",
  "MEDIUM",
  "HIGH",
] as const;
export type CommercialIntensity = (typeof COMMERCIAL_INTENSITIES)[number];

/** Controlled vocabulary for choosing a reusable template, not for customer copy. */
export const TEMPLATE_BUSINESS_TYPES = [
  "SAAS",
  "ECOMMERCE",
  "LOCAL_SERVICE",
  "BEAUTY_WELLNESS",
  "HOSPITALITY",
  "PROFESSIONAL_SERVICES",
  "AGENCY",
  "CREATOR",
  "GENERIC",
] as const;
export type TemplateBusinessType = (typeof TEMPLATE_BUSINESS_TYPES)[number];

export const TEMPLATE_PURPOSES = [
  "product_showcase",
  "feature_spotlight",
  "educational",
  "checklist",
  "how_to",
  "comparison",
  "before_after",
  "testimonial",
  "social_proof",
  "offer",
  "announcement",
  "launch",
  "seasonal",
  "FAQ",
  "quote",
  "statistic",
  "process",
  "benefit",
  "menu_item",
  "event",
] as const;
export type TemplatePurpose = (typeof TEMPLATE_PURPOSES)[number];

export const TEMPLATE_MARKETING_GOALS = [
  "awareness",
  "engagement",
  "education",
  "conversion",
  "trust",
  "retention",
] as const;
export type TemplateMarketingGoal = (typeof TEMPLATE_MARKETING_GOALS)[number];

export const TEMPLATE_ASSET_TYPES = [
  "product_image",
  "app_screenshot",
  "service_photo",
  "before_after_pair",
  "person_photo",
  "logo",
  "no_image_required",
] as const;
export type TemplateAssetType = (typeof TEMPLATE_ASSET_TYPES)[number];

const templateMetadataSchema = z
  .object({
    family: z.string().regex(/^[A-Z][A-Z0-9_]*$/),
    variant: z.string().regex(/^[A-Z][A-Z0-9_]*$/),
    businessTypes: z.array(z.enum(TEMPLATE_BUSINESS_TYPES)).min(1).max(9),
    purposes: z.array(z.enum(TEMPLATE_PURPOSES)).min(1).max(6),
    goals: z.array(z.enum(TEMPLATE_MARKETING_GOALS)).min(1).max(6),
    visualStyleTags: z.array(z.string().min(2).max(32)).min(1).max(8),
    assetRequirements: z
      .object({
        required: z.array(z.enum(TEMPLATE_ASSET_TYPES)).max(4),
        optional: z.array(z.enum(TEMPLATE_ASSET_TYPES)).max(4),
      })
      .strict(),
    supports: z
      .object({
        cta: z.boolean(),
        price: z.boolean(),
        badge: z.boolean(),
        testimonial: z.boolean(),
        bullets: z.boolean(),
        maximumBullets: z.number().int().min(0).max(8),
      })
      .strict(),
    /** Context belongs to reusable layout metadata, not to its original source. */
    creativeContext: z.enum(CREATIVE_CONTEXTS).optional(),
    commercialIntensity: z.enum(COMMERCIAL_INTENSITIES).optional(),
    feedNaturalnessScore: z.number().min(0).max(1).optional(),
    organicSocialSuitabilityScore: z.number().min(0).max(1).optional(),
    promotionalSocialSuitabilityScore: z.number().min(0).max(1).optional(),
    paidAdSuitabilityScore: z.number().min(0).max(1).optional(),
  })
  .strict();

const assetSlotSchema = z.object({
  name: z.string().regex(/^[a-z][a-zA-Z0-9]*$/),
  required: z.boolean(),
  minimumWidth: z.number().int().min(0).max(4000),
  minimumHeight: z.number().int().min(0).max(4000),
  preferredAspectRatio: z.string().regex(/^\d+:\d+$/),
  cropMode: z.enum(["COVER", "CONTAIN"]),
  focalArea: z.object({
    x: z.number().min(0).max(1),
    y: z.number().min(0).max(1),
  }),
  supportsTransparentBackground: z.boolean(),
  requiresAuthenticMedia: z.boolean(),
  allowAiGenerated: z.boolean(),
});

const sourceReferenceSchema = z.object({
  referencePath: z.string().min(1),
  family: z.string().min(2).max(100),
  rebuiltAt: z.string().datetime(),
  referenceFontImpression: z.string().min(2).max(120),
  productionFontToken: z.string().min(2).max(120),
  fontSubstitutionReason: z.string().min(2).max(240),
});

const outputFormatSchema = z.enum(outputFormats);
const providerSchema = z.enum(SOCIAL_PROVIDERS);
const normalizedTextRegionSchema = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  width: z.number().positive().max(1),
  height: z.number().positive().max(1),
  minimumFontSize: z.number().int().min(8).max(240),
  maximumFontSize: z.number().int().min(8).max(240),
});

const formatTextRegionsSchema = z.object({
  format: outputFormatSchema,
  headline: normalizedTextRegionSchema,
  supportingText: normalizedTextRegionSchema,
  cta: normalizedTextRegionSchema,
});

const templateCapabilitiesSchema = z
  .object({
    supportedCreativeFormats: z.array(z.enum(CREATIVE_FORMATS)).min(1),
    minAssets: z.number().int().min(0).max(10),
    maxAssets: z.number().int().min(0).max(10),
    supportsScreenshot: z.boolean(),
    supportsAnnotations: z.boolean(),
    supportsAiSupportingVisual: z.boolean(),
    supportsDataVisual: z.boolean(),
    supportsCarousel: z.boolean(),
    supportedSlideCounts: z
      .array(z.number().int().min(1).max(10))
      .max(10)
      .optional(),
    supportedPlatforms: z.array(providerSchema).min(1),
    supportedAspectRatios: z
      .array(z.string().regex(/^\d+:\d+$/))
      .min(1)
      .max(8),
  })
  .strict();

export const creativeTemplateDefinitionSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    version: z.number().int().positive(),
    name: z.string().min(2).max(100),
    category: z.enum(TEMPLATE_CATEGORIES),
    supportedFormats: z.array(outputFormatSchema).min(1),
    supportedPlatforms: z.array(providerSchema).min(1),
    supportedTones: z.array(z.enum(TEMPLATE_TONES)).min(1),
    metadata: templateMetadataSchema,
    capabilities: templateCapabilitiesSchema,
    requirements: z.object({
      minImages: z.number().int().min(0).max(3),
      maxImages: z.number().int().min(0).max(3),
      supportsNoImage: z.boolean(),
      requiresLogo: z.boolean(),
      requiredFields: z.array(z.enum(["headline", "supportingText", "cta"])),
    }),
    textConstraints: z.object({
      headlineMaxCharacters: z.number().int().min(8).max(160),
      headlineMaxLines: z.number().int().min(1).max(6),
      supportingTextMaxCharacters: z.number().int().min(0).max(360),
      supportingTextMaxLines: z.number().int().min(0).max(6),
      ctaMaxCharacters: z.number().int().min(0).max(64),
    }),
    assetConstraints: z.object({
      preferredAspectRatios: z.array(z.string().regex(/^\d+:\d+$/)).max(4),
      minimumWidth: z.number().int().min(0).max(4000),
      minimumHeight: z.number().int().min(0).max(4000),
      allowAiGenerated: z.boolean(),
    }),
    assetSlots: z.array(assetSlotSchema).max(4).optional(),
    sourceReference: sourceReferenceSchema.optional(),
    layout: z.object({
      width: z.number().int().positive(),
      height: z.number().int().positive(),
      renderer: z.literal("SHARP_SVG"),
      rendererKey: z.string().regex(/^[a-z0-9_]+$/),
      definitionPath: z.string().regex(/^lib\/templates\/[a-z0-9_./-]+\.ts$/),
      textRegions: z.array(formatTextRegionsSchema).min(1).max(8).optional(),
    }),
    tags: z.array(z.string().min(1).max(48)).max(16),
    status: z.enum(TEMPLATE_STATUSES),
  })
  .strict();

export type CreativeTemplateDefinition = z.infer<
  typeof creativeTemplateDefinitionSchema
>;

export type TemplateValidationIssue = {
  code:
    | "INVALID_SCHEMA"
    | "INVALID_IMAGE_RANGE"
    | "NO_IMAGE_CONFLICT"
    | "BEFORE_AFTER_REQUIRES_TWO_IMAGES"
    | "INVALID_TEXT_REGION"
    | "MISSING_TEXT_REGION"
    | "INVALID_CAPABILITY_ASSET_RANGE"
    | "CAPABILITY_PLATFORM_MISMATCH"
    | "INVALID_CAROUSEL_CAPABILITY"
    | "AI_SUPPORTING_VISUAL_CONFLICT"
    | "UNQUALIFIED_TEMPLATE";
  message: string;
};

export function validateTemplateDefinition(raw: unknown) {
  const parsed = creativeTemplateDefinitionSchema.safeParse(raw);
  if (!parsed.success)
    return {
      success: false as const,
      issues: parsed.error.issues.map((issue) => ({
        code: "INVALID_SCHEMA" as const,
        message: `${issue.path.join(".")}: ${issue.message}`,
      })),
    };
  const definition = parsed.data;
  const issues: TemplateValidationIssue[] = [];
  if (definition.requirements.minImages > definition.requirements.maxImages)
    issues.push({
      code: "INVALID_IMAGE_RANGE",
      message: "minImages cannot exceed maxImages.",
    });
  if (
    definition.requirements.supportsNoImage &&
    definition.requirements.minImages > 0
  )
    issues.push({
      code: "NO_IMAGE_CONFLICT",
      message: "A no-image template cannot require an image.",
    });
  if (definition.capabilities.minAssets > definition.capabilities.maxAssets)
    issues.push({
      code: "INVALID_CAPABILITY_ASSET_RANGE",
      message: "capabilities.minAssets cannot exceed capabilities.maxAssets.",
    });
  if (
    definition.capabilities.minAssets !== definition.requirements.minImages ||
    definition.capabilities.maxAssets !== definition.requirements.maxImages
  )
    issues.push({
      code: "INVALID_CAPABILITY_ASSET_RANGE",
      message:
        "Capability asset range must match the renderer image requirement.",
    });
  if (
    definition.capabilities.supportedPlatforms.some(
      (platform) => !definition.supportedPlatforms.includes(platform),
    )
  )
    issues.push({
      code: "CAPABILITY_PLATFORM_MISMATCH",
      message: "Capability platforms must be a subset of supportedPlatforms.",
    });
  if (
    definition.capabilities.supportsCarousel !==
    definition.capabilities.supportedCreativeFormats.includes("carousel_story")
  )
    issues.push({
      code: "INVALID_CAROUSEL_CAPABILITY",
      message: "Carousel support must match carousel_story format support.",
    });
  if (
    definition.capabilities.supportsCarousel &&
    !definition.capabilities.supportedSlideCounts?.length
  )
    issues.push({
      code: "INVALID_CAROUSEL_CAPABILITY",
      message: "Carousel templates must declare supported slide counts.",
    });
  if (
    definition.capabilities.supportsAiSupportingVisual !==
    definition.capabilities.supportedCreativeFormats.includes(
      "ai_supporting_visual",
    )
  )
    issues.push({
      code: "AI_SUPPORTING_VISUAL_CONFLICT",
      message:
        "AI supporting visual support must match the declared creative formats.",
    });
  if (
    definition.category === "BEFORE_AFTER" &&
    (definition.requirements.minImages < 2 ||
      definition.requirements.maxImages < 2)
  )
    issues.push({
      code: "BEFORE_AFTER_REQUIRES_TWO_IMAGES",
      message: "Before-and-after templates must require two approved images.",
    });
  if (definition.layout.textRegions) {
    const formats = new Set(
      definition.layout.textRegions.map((regions) => regions.format),
    );
    for (const format of definition.supportedFormats)
      if (!formats.has(format))
        issues.push({
          code: "MISSING_TEXT_REGION",
          message: `No measured text regions are defined for ${format}.`,
        });
    for (const regions of definition.layout.textRegions)
      for (const [name, region] of Object.entries({
        headline: regions.headline,
        supportingText: regions.supportingText,
        cta: regions.cta,
      }))
        if (
          region.x + region.width > 1 ||
          region.y + region.height > 1 ||
          region.minimumFontSize > region.maximumFontSize
        )
          issues.push({
            code: "INVALID_TEXT_REGION",
            message: `${regions.format} ${name} region exceeds the canvas or has an invalid font-size range.`,
          });
  }
  return issues.length
    ? { success: false as const, issues }
    : { success: true as const, definition };
}

export function isTemplateAvailable(definition: CreativeTemplateDefinition) {
  return (
    definition.status === "APPROVED" ||
    definition.status === "ONBOARDING_APPROVED"
  );
}

export function supportsFormat(
  definition: CreativeTemplateDefinition,
  format: OutputFormat,
  platform: SocialProvider,
) {
  return (
    definition.supportedFormats.includes(format) &&
    definition.supportedPlatforms.includes(platform)
  );
}

export function supportsCreativeFormat(
  definition: CreativeTemplateDefinition,
  creativeFormat: CreativeFormat,
) {
  return definition.capabilities.supportedCreativeFormats.includes(
    creativeFormat,
  );
}
