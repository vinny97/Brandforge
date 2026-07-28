import type { CreativeTemplateDefinition, TemplateCategory } from "./contract";

type FamilyInput = {
  id: string;
  name: string;
  category: TemplateCategory;
  minImages?: number;
  maxImages?: number;
  supportsNoImage?: boolean;
  requiredFields?: Array<"headline" | "supportingText" | "cta">;
};

function definition(input: FamilyInput): CreativeTemplateDefinition {
  return {
    id: input.id,
    version: 1,
    name: input.name,
    category: input.category,
    supportedFormats: ["INSTAGRAM_SQUARE", "INSTAGRAM_PORTRAIT", "INSTAGRAM_STORY", "FACEBOOK_LANDSCAPE"],
    supportedPlatforms: ["INSTAGRAM", "FACEBOOK"],
    supportedTones: ["PREMIUM", "BOLD", "CALM", "EDITORIAL"],
    requirements: {
      minImages: input.minImages ?? 1,
      maxImages: input.maxImages ?? 1,
      supportsNoImage: input.supportsNoImage ?? false,
      requiresLogo: false,
      requiredFields: input.requiredFields ?? ["headline"],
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
      allowAiGenerated: false,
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
  definition({ id: "editorial-split", name: "Editorial split", category: "PRODUCT_SHOWCASE" }),
  definition({ id: "bold-frame", name: "Bold frame", category: "CALL_TO_ACTION" }),
  definition({ id: "quiet-luxury", name: "Quiet luxury", category: "SERVICE_SHOWCASE" }),
  definition({ id: "product-stage", name: "Product stage", category: "FEATURE_SPOTLIGHT" }),
  definition({ id: "soft-gradient", name: "Soft gradient", category: "ANNOUNCEMENT", supportsNoImage: true, minImages: 0 }),
  definition({ id: "numbered-guide", name: "Numbered guide", category: "EDUCATIONAL_TIP", supportsNoImage: true, minImages: 0 }),
  definition({ id: "proof-quote", name: "Proof quote", category: "TESTIMONIAL", supportsNoImage: true, minImages: 0 }),
  definition({ id: "kinetic-type", name: "Kinetic type", category: "QUOTE", supportsNoImage: true, minImages: 0 }),
  definition({ id: "photo-window", name: "Photo window", category: "NEW_PRODUCT" }),
  definition({ id: "minimal-offer", name: "Minimal offer", category: "OFFER", supportsNoImage: true, minImages: 0 }),
  definition({ id: "layered-cards", name: "Layered cards", category: "LIST", supportsNoImage: true, minImages: 0 }),
  definition({ id: "modernist-grid", name: "Modernist grid", category: "FOUNDER_INSIGHT", supportsNoImage: true, minImages: 0 }),
];
