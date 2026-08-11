import type { CreativeTemplateDefinition, TemplateCategory } from "./contract";
import type { CreativeFormat } from "@/lib/creatives/strategy/types";

type FamilyInput = {
  id: string;
  name: string;
  category: TemplateCategory;
  minImages?: number;
  maxImages?: number;
  supportsNoImage?: boolean;
  requiredFields?: Array<"headline" | "supportingText" | "cta">;
  supportedCreativeFormats?: CreativeFormat[];
  allowAiGenerated?: boolean;
  metadata: CreativeTemplateDefinition["metadata"];
};

function definition(input: FamilyInput): CreativeTemplateDefinition {
  return {
    id: input.id,
    version: 2,
    name: input.name,
    category: input.category,
    supportedFormats: [
      "INSTAGRAM_SQUARE",
      "INSTAGRAM_PORTRAIT",
      "INSTAGRAM_STORY",
      "FACEBOOK_LANDSCAPE",
    ],
    supportedPlatforms: ["INSTAGRAM", "FACEBOOK"],
    supportedTones: ["PREMIUM", "BOLD", "CALM", "EDITORIAL"],
    metadata: input.metadata,
    requirements: {
      minImages: input.minImages ?? 1,
      maxImages: input.maxImages ?? 1,
      supportsNoImage: input.supportsNoImage ?? false,
      requiresLogo: false,
      requiredFields: input.requiredFields ?? ["headline"],
    },
    capabilities: {
      supportedCreativeFormats:
        input.supportedCreativeFormats ??
        (input.supportsNoImage ? ["typography"] : ["asset_led"]),
      minAssets: input.minImages ?? (input.supportsNoImage ? 0 : 1),
      maxAssets: input.maxImages ?? 1,
      supportsScreenshot: (input.supportedCreativeFormats ?? []).some(
        (format) => ["product_screenshot", "website_capture"].includes(format),
      ),
      supportsAnnotations: false,
      supportsAiSupportingVisual: (
        input.supportedCreativeFormats ?? []
      ).includes("ai_supporting_visual"),
      supportsDataVisual: (input.supportedCreativeFormats ?? []).includes(
        "data_visual",
      ),
      supportsCarousel: (input.supportedCreativeFormats ?? []).includes(
        "carousel_story",
      ),
      supportedPlatforms: ["INSTAGRAM", "FACEBOOK"],
      supportedAspectRatios: ["1:1", "4:5", "9:16"],
    },
    textConstraints: {
      headlineMaxCharacters: 84,
      headlineMaxLines: 4,
      supportingTextMaxCharacters: 180,
      supportingTextMaxLines: 4,
      ctaMaxCharacters: 42,
    },
    assetConstraints: {
      preferredAspectRatios: ["1:1", "4:5", "9:16"],
      minimumWidth: 600,
      minimumHeight: 600,
      allowAiGenerated: input.allowAiGenerated ?? false,
    },
    layout: {
      width: 1080,
      height: 1350,
      renderer: "SHARP_SVG",
      rendererKey: input.id.replaceAll("-", "_"),
      definitionPath: "lib/templates/internal-template-definitions.ts",
    },
    tags: [input.id, input.category.toLowerCase()],
    status: "DRAFT",
  };
}

export const internalTemplateDefinitions: CreativeTemplateDefinition[] = [
  definition({
    id: "editorial-split",
    name: "Editorial split",
    category: "PRODUCT_SHOWCASE",
    supportedCreativeFormats: [
      "asset_led",
      "product_screenshot",
      "website_capture",
      "ai_supporting_visual",
    ],
    allowAiGenerated: true,
    metadata: {
      family: "PRODUCT_SHOWCASE",
      variant: "EDITORIAL_SPLIT",
      businessTypes: ["ECOMMERCE", "SAAS", "BEAUTY_WELLNESS", "GENERIC"],
      purposes: ["product_showcase", "feature_spotlight", "benefit"],
      goals: ["awareness", "conversion"],
      visualStyleTags: ["editorial", "premium", "clean"],
      assetRequirements: { required: ["product_image"], optional: ["logo", "app_screenshot"] },
      supports: { cta: true, price: false, badge: true, testimonial: false, bullets: false, maximumBullets: 0 },
    },
  }),
  definition({
    id: "bold-frame",
    name: "Bold frame",
    category: "CALL_TO_ACTION",
    supportedCreativeFormats: ["asset_led", "ai_supporting_visual"],
    allowAiGenerated: true,
    metadata: {
      family: "CALL_TO_ACTION",
      variant: "BOLD_FRAME",
      businessTypes: ["LOCAL_SERVICE", "PROFESSIONAL_SERVICES", "AGENCY", "GENERIC"],
      purposes: ["offer", "announcement", "event"],
      goals: ["conversion", "engagement"],
      visualStyleTags: ["bold", "clean", "professional"],
      assetRequirements: { required: ["product_image"], optional: ["logo", "service_photo"] },
      supports: { cta: true, price: true, badge: true, testimonial: false, bullets: false, maximumBullets: 0 },
    },
  }),
  definition({
    id: "quiet-luxury",
    name: "Quiet luxury",
    category: "SERVICE_SHOWCASE",
    supportedCreativeFormats: ["asset_led", "website_capture"],
    metadata: {
      family: "SERVICE_SHOWCASE",
      variant: "QUIET_LUXURY",
      businessTypes: ["LOCAL_SERVICE", "PROFESSIONAL_SERVICES", "BEAUTY_WELLNESS", "HOSPITALITY"],
      purposes: ["product_showcase", "benefit", "announcement"],
      goals: ["awareness", "trust", "conversion"],
      visualStyleTags: ["premium", "luxury", "minimal"],
      assetRequirements: { required: ["service_photo"], optional: ["logo"] },
      supports: { cta: true, price: false, badge: false, testimonial: false, bullets: false, maximumBullets: 0 },
    },
  }),
  definition({
    id: "product-stage",
    name: "Product stage",
    category: "FEATURE_SPOTLIGHT",
    supportedCreativeFormats: [
      "asset_led",
      "product_screenshot",
      "website_capture",
      "ai_supporting_visual",
    ],
    allowAiGenerated: true,
    metadata: {
      family: "FEATURE_SPOTLIGHT",
      variant: "PRODUCT_STAGE",
      businessTypes: ["ECOMMERCE", "SAAS", "BEAUTY_WELLNESS", "GENERIC"],
      purposes: ["feature_spotlight", "benefit", "product_showcase"],
      goals: ["education", "conversion", "awareness"],
      visualStyleTags: ["clean", "premium", "professional"],
      assetRequirements: { required: ["product_image"], optional: ["app_screenshot", "logo"] },
      supports: { cta: true, price: false, badge: true, testimonial: false, bullets: true, maximumBullets: 3 },
    },
  }),
  definition({
    id: "soft-gradient",
    name: "Soft gradient",
    category: "ANNOUNCEMENT",
    supportsNoImage: true,
    minImages: 0,
    supportedCreativeFormats: ["typography"],
    metadata: {
      family: "ANNOUNCEMENT",
      variant: "SOFT_GRADIENT",
      businessTypes: ["SAAS", "ECOMMERCE", "LOCAL_SERVICE", "CREATOR", "GENERIC"],
      purposes: ["announcement", "launch", "seasonal"],
      goals: ["awareness", "engagement"],
      visualStyleTags: ["clean", "friendly", "minimal"],
      assetRequirements: { required: ["no_image_required"], optional: ["logo"] },
      supports: { cta: true, price: false, badge: true, testimonial: false, bullets: false, maximumBullets: 0 },
    },
  }),
  definition({
    id: "numbered-guide",
    name: "Numbered guide",
    category: "EDUCATIONAL_TIP",
    supportsNoImage: true,
    minImages: 0,
    supportedCreativeFormats: ["checklist", "process", "typography"],
    metadata: {
      family: "EDUCATIONAL_CHECKLIST",
      variant: "NUMBERED_GUIDE",
      businessTypes: ["SAAS", "PROFESSIONAL_SERVICES", "AGENCY", "CREATOR", "GENERIC"],
      purposes: ["educational", "checklist", "how_to", "process"],
      goals: ["education", "engagement", "trust"],
      visualStyleTags: ["clean", "professional", "friendly"],
      assetRequirements: { required: ["no_image_required"], optional: ["logo"] },
      supports: { cta: true, price: false, badge: true, testimonial: false, bullets: true, maximumBullets: 5 },
    },
  }),
  definition({
    id: "proof-quote",
    name: "Proof quote",
    category: "TESTIMONIAL",
    supportsNoImage: true,
    minImages: 0,
    supportedCreativeFormats: ["quote_proof", "typography"],
    metadata: {
      family: "TESTIMONIAL",
      variant: "PROOF_QUOTE",
      businessTypes: ["ECOMMERCE", "LOCAL_SERVICE", "BEAUTY_WELLNESS", "PROFESSIONAL_SERVICES", "GENERIC"],
      purposes: ["testimonial", "social_proof", "quote"],
      goals: ["trust", "conversion"],
      visualStyleTags: ["clean", "premium", "professional"],
      assetRequirements: { required: ["no_image_required"], optional: ["person_photo", "logo"] },
      supports: { cta: true, price: false, badge: true, testimonial: true, bullets: false, maximumBullets: 0 },
    },
  }),
  definition({
    id: "photo-window",
    name: "Photo window",
    category: "NEW_PRODUCT",
    supportedCreativeFormats: [
      "asset_led",
      "website_capture",
      "ai_supporting_visual",
    ],
    allowAiGenerated: true,
    metadata: {
      family: "PRODUCT_LAUNCH",
      variant: "PHOTO_WINDOW",
      businessTypes: ["ECOMMERCE", "BEAUTY_WELLNESS", "HOSPITALITY", "CREATOR"],
      purposes: ["product_showcase", "announcement", "launch"],
      goals: ["awareness", "conversion", "engagement"],
      visualStyleTags: ["clean", "playful", "premium"],
      assetRequirements: { required: ["product_image"], optional: ["logo"] },
      supports: { cta: true, price: false, badge: true, testimonial: false, bullets: false, maximumBullets: 0 },
    },
  }),
  definition({
    id: "minimal-offer",
    name: "Minimal offer",
    category: "OFFER",
    supportsNoImage: true,
    minImages: 0,
    supportedCreativeFormats: ["typography"],
    metadata: {
      family: "OFFER",
      variant: "MINIMAL_OFFER",
      businessTypes: ["ECOMMERCE", "LOCAL_SERVICE", "HOSPITALITY", "GENERIC"],
      purposes: ["offer", "announcement"],
      goals: ["conversion", "retention"],
      visualStyleTags: ["bold", "clean", "minimal"],
      assetRequirements: { required: ["no_image_required"], optional: ["product_image", "logo"] },
      supports: { cta: true, price: true, badge: true, testimonial: false, bullets: false, maximumBullets: 0 },
    },
  }),
  definition({
    id: "layered-cards",
    name: "Layered cards",
    category: "LIST",
    supportsNoImage: true,
    minImages: 0,
    supportedCreativeFormats: ["checklist", "process", "typography"],
    metadata: {
      family: "CARD_GRID",
      variant: "LAYERED_CARDS",
      businessTypes: ["SAAS", "PROFESSIONAL_SERVICES", "AGENCY", "CREATOR", "GENERIC"],
      purposes: ["educational", "checklist", "process", "FAQ"],
      goals: ["education", "engagement", "trust"],
      visualStyleTags: ["clean", "editorial", "friendly"],
      assetRequirements: { required: ["no_image_required"], optional: ["logo"] },
      supports: { cta: true, price: false, badge: false, testimonial: false, bullets: true, maximumBullets: 4 },
    },
  }),
  definition({
    id: "modernist-grid",
    name: "Modernist grid",
    category: "FOUNDER_INSIGHT",
    supportsNoImage: true,
    minImages: 0,
    supportedCreativeFormats: ["typography"],
    metadata: {
      family: "TYPOGRAPHY_LED",
      variant: "MODERNIST_GRID",
      businessTypes: ["SAAS", "AGENCY", "PROFESSIONAL_SERVICES", "CREATOR", "GENERIC"],
      purposes: ["quote", "statistic", "educational", "announcement"],
      goals: ["awareness", "engagement", "trust"],
      visualStyleTags: ["editorial", "bold", "professional"],
      assetRequirements: { required: ["no_image_required"], optional: ["logo"] },
      supports: { cta: true, price: false, badge: false, testimonial: false, bullets: false, maximumBullets: 0 },
    },
  }),
];
