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
};

function definition(input: FamilyInput): CreativeTemplateDefinition {
  return {
    id: input.id,
    version: 1,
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
  }),
  definition({
    id: "bold-frame",
    name: "Bold frame",
    category: "CALL_TO_ACTION",
    supportedCreativeFormats: ["asset_led", "ai_supporting_visual"],
    allowAiGenerated: true,
  }),
  definition({
    id: "quiet-luxury",
    name: "Quiet luxury",
    category: "SERVICE_SHOWCASE",
    supportedCreativeFormats: ["asset_led", "website_capture"],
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
  }),
  definition({
    id: "soft-gradient",
    name: "Soft gradient",
    category: "ANNOUNCEMENT",
    supportsNoImage: true,
    minImages: 0,
    supportedCreativeFormats: ["typography"],
  }),
  definition({
    id: "numbered-guide",
    name: "Numbered guide",
    category: "EDUCATIONAL_TIP",
    supportsNoImage: true,
    minImages: 0,
    supportedCreativeFormats: ["checklist", "process", "typography"],
  }),
  definition({
    id: "proof-quote",
    name: "Proof quote",
    category: "TESTIMONIAL",
    supportsNoImage: true,
    minImages: 0,
    supportedCreativeFormats: ["quote_proof", "typography"],
  }),
  definition({
    id: "kinetic-type",
    name: "Kinetic type",
    category: "QUOTE",
    supportsNoImage: true,
    minImages: 0,
    supportedCreativeFormats: ["typography"],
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
  }),
  definition({
    id: "minimal-offer",
    name: "Minimal offer",
    category: "OFFER",
    supportsNoImage: true,
    minImages: 0,
    supportedCreativeFormats: ["typography"],
  }),
  definition({
    id: "layered-cards",
    name: "Layered cards",
    category: "LIST",
    supportsNoImage: true,
    minImages: 0,
    supportedCreativeFormats: ["checklist", "process", "typography"],
  }),
  definition({
    id: "modernist-grid",
    name: "Modernist grid",
    category: "FOUNDER_INSIGHT",
    supportsNoImage: true,
    minImages: 0,
    supportedCreativeFormats: ["typography"],
  }),
];
