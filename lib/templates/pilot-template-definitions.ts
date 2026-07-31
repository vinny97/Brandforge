import type { CreativeTemplateDefinition } from "./contract";

/**
 * Internal-only pilot definitions. These never enter the production registry
 * until a review explicitly promotes them into internal-template-definitions.
 */
export const pilotTemplateDefinitions: CreativeTemplateDefinition[] = [
  {
    id: "pedestal-product-pilot",
    version: 1,
    name: "Pedestal product showcase (pilot)",
    category: "PRODUCT_SHOWCASE",
    supportedFormats: ["INSTAGRAM_SQUARE", "INSTAGRAM_PORTRAIT"],
    supportedPlatforms: ["INSTAGRAM"],
    supportedTones: ["PREMIUM", "CALM", "EDITORIAL"],
    capabilities: {
      supportedCreativeFormats: ["asset_led", "ai_supporting_visual"],
      minAssets: 1,
      maxAssets: 1,
      supportsScreenshot: false,
      supportsAnnotations: false,
      supportsAiSupportingVisual: true,
      supportsDataVisual: false,
      supportsCarousel: false,
      supportedPlatforms: ["INSTAGRAM"],
      supportedAspectRatios: ["1:1", "4:5", "3:4"],
    },
    requirements: {
      minImages: 1,
      maxImages: 1,
      supportsNoImage: false,
      requiresLogo: false,
      requiredFields: ["headline", "cta"],
    },
    textConstraints: {
      headlineMaxCharacters: 52,
      headlineMaxLines: 3,
      supportingTextMaxCharacters: 120,
      supportingTextMaxLines: 3,
      ctaMaxCharacters: 28,
    },
    assetConstraints: {
      preferredAspectRatios: ["1:1", "4:5", "3:4"],
      minimumWidth: 720,
      minimumHeight: 720,
      allowAiGenerated: true,
    },
    assetSlots: [
      {
        name: "primaryProduct",
        required: true,
        minimumWidth: 720,
        minimumHeight: 720,
        preferredAspectRatio: "4:5",
        cropMode: "COVER",
        focalArea: { x: 0.5, y: 0.58 },
        supportsTransparentBackground: true,
        requiresAuthenticMedia: false,
        allowAiGenerated: true,
      },
    ],
    sourceReference: {
      referencePath:
        "ad-templates-organized/general-product/batch_1775662772928_13e1ec-1-8c4b91.png",
      family: "PRODUCT_ON_PEDESTAL",
      rebuiltAt: "2026-07-29T00:00:00.000Z",
      referenceFontImpression:
        "high-contrast editorial serif paired with neutral sans",
      productionFontToken: "Arial",
      fontSubstitutionReason:
        "Arial is an approved deterministic server-rendered fallback; no reference font is shipped.",
    },
    layout: {
      width: 1080,
      height: 1350,
      renderer: "SHARP_SVG",
      rendererKey: "pedestal_product",
      definitionPath: "lib/templates/pilot-template-definitions.ts",
      textRegions: [
        {
          format: "INSTAGRAM_SQUARE",
          headline: {
            x: 0.075,
            y: 0.555,
            width: 0.85,
            height: 0.155,
            minimumFontSize: 54,
            maximumFontSize: 76,
          },
          supportingText: {
            x: 0.075,
            y: 0.72,
            width: 0.85,
            height: 0.105,
            minimumFontSize: 26,
            maximumFontSize: 32,
          },
          cta: {
            x: 0.075,
            y: 0.865,
            width: 0.32,
            height: 0.06,
            minimumFontSize: 16,
            maximumFontSize: 22,
          },
        },
        {
          format: "INSTAGRAM_PORTRAIT",
          headline: {
            x: 0.075,
            y: 0.555,
            width: 0.85,
            height: 0.145,
            minimumFontSize: 54,
            maximumFontSize: 80,
          },
          supportingText: {
            x: 0.075,
            y: 0.71,
            width: 0.85,
            height: 0.105,
            minimumFontSize: 26,
            maximumFontSize: 34,
          },
          cta: {
            x: 0.075,
            y: 0.87,
            width: 0.32,
            height: 0.055,
            minimumFontSize: 16,
            maximumFontSize: 22,
          },
        },
      ],
    },
    tags: [
      "pilot",
      "product_on_pedestal",
      "product_showcase",
      "editorial_product",
    ],
    status: "DRAFT",
  },
];
