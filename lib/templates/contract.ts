import { z } from "zod";
import { outputFormats, type OutputFormat } from "@/lib/domain/types";
import { SOCIAL_PROVIDERS, type SocialProvider } from "@/lib/social/capability-types";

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

export const TEMPLATE_TONES = ["PREMIUM", "BOLD", "CALM", "PLAYFUL", "EDITORIAL"] as const;
export type TemplateTone = (typeof TEMPLATE_TONES)[number];

export const TEMPLATE_STATUSES = ["DRAFT", "QUALIFIED", "DISABLED"] as const;
export type TemplateStatus = (typeof TEMPLATE_STATUSES)[number];

const outputFormatSchema = z.enum(outputFormats);
const providerSchema = z.enum(SOCIAL_PROVIDERS);

export const creativeTemplateDefinitionSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    version: z.number().int().positive(),
    name: z.string().min(2).max(100),
    category: z.enum(TEMPLATE_CATEGORIES),
    supportedFormats: z.array(outputFormatSchema).min(1),
    supportedPlatforms: z.array(providerSchema).min(1),
    supportedTones: z.array(z.enum(TEMPLATE_TONES)).min(1),
    requirements: z.object({
      minImages: z.number().int().min(0).max(2),
      maxImages: z.number().int().min(0).max(2),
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
    layout: z.object({
      width: z.number().int().positive(),
      height: z.number().int().positive(),
      renderer: z.literal("SHARP_SVG"),
      rendererKey: z.string().regex(/^[a-z0-9_]+$/),
      definitionPath: z.string().regex(/^lib\/templates\/[a-z0-9_./-]+\.ts$/),
    }),
    tags: z.array(z.string().min(1).max(48)).max(16),
    status: z.enum(TEMPLATE_STATUSES),
  })
  .strict();

export type CreativeTemplateDefinition = z.infer<typeof creativeTemplateDefinitionSchema>;

export type TemplateValidationIssue = {
  code:
    | "INVALID_SCHEMA"
    | "INVALID_IMAGE_RANGE"
    | "NO_IMAGE_CONFLICT"
    | "BEFORE_AFTER_REQUIRES_TWO_IMAGES"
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
    issues.push({ code: "INVALID_IMAGE_RANGE", message: "minImages cannot exceed maxImages." });
  if (definition.requirements.supportsNoImage && definition.requirements.minImages > 0)
    issues.push({ code: "NO_IMAGE_CONFLICT", message: "A no-image template cannot require an image." });
  if (
    definition.category === "BEFORE_AFTER" &&
    (definition.requirements.minImages < 2 || definition.requirements.maxImages < 2)
  )
    issues.push({
      code: "BEFORE_AFTER_REQUIRES_TWO_IMAGES",
      message: "Before-and-after templates must require two approved images.",
    });
  return issues.length
    ? { success: false as const, issues }
    : { success: true as const, definition };
}

export function isTemplateAvailable(definition: CreativeTemplateDefinition) {
  return definition.status === "QUALIFIED";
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
