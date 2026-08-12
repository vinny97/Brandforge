import type { CreativeTemplateDefinition } from "../../contract";
import { onboardingTemplateDefinitions } from "./onboarding-template-definitions";

/**
 * The manually approved production catalogue.
 *
 * It intentionally starts empty. A template must be reviewed in the DRAFT and
 * QA stages before its final definition is added here as APPROVED. Only a
 * separately validated subset may be ONBOARDING_APPROVED.
 */
export const beforeAfterProofGrid01: CreativeTemplateDefinition = {
  id: "before-after-proof-grid-01",
  version: 1,
  name: "Before / After Proof Grid",
  category: "BEFORE_AFTER",
  // The supplied render spec is 1080×1350. Add the canonical 1:1 variant
  // only after it has its own measured layout and fixture gallery.
  supportedFormats: ["INSTAGRAM_PORTRAIT"],
  supportedPlatforms: ["INSTAGRAM", "FACEBOOK", "LINKEDIN", "TIKTOK"],
  supportedTones: ["PREMIUM", "BOLD", "CALM", "EDITORIAL"],
  metadata: {
    family: "BEFORE_AFTER_PROOF",
    variant: "HERO_TOP_LEFT_TEXT_TOP_RIGHT_DOUBLE_COMPARISON_BOTTOM",
    businessTypes: [
      "BEAUTY_WELLNESS",
      "ECOMMERCE",
      "LOCAL_SERVICE",
      "HOSPITALITY",
      "PROFESSIONAL_SERVICES",
      "AGENCY",
      "GENERIC",
    ],
    purposes: ["before_after", "comparison", "social_proof"],
    goals: ["awareness", "trust", "conversion", "engagement"],
    visualStyleTags: [
      "clean",
      "minimal",
      "proof_led",
      "comparison",
      "image_led",
      "premium",
      "editorial",
    ],
    creativeContext: "ORGANIC_SOCIAL",
    commercialIntensity: "LOW",
    feedNaturalnessScore: 0.91,
    organicSocialSuitabilityScore: 0.95,
    promotionalSocialSuitabilityScore: 0.48,
    paidAdSuitabilityScore: 0.25,
    assetRequirements: {
      required: ["product_image", "before_after_pair"],
      optional: [],
    },
    supports: {
      cta: false,
      price: false,
      badge: true,
      testimonial: false,
      bullets: false,
      maximumBullets: 0,
    },
  },
  capabilities: {
    supportedCreativeFormats: ["before_after", "comparison"],
    minAssets: 3,
    maxAssets: 3,
    supportsScreenshot: true,
    supportsAnnotations: true,
    supportsAiSupportingVisual: false,
    supportsDataVisual: false,
    supportsCarousel: false,
    supportedPlatforms: ["INSTAGRAM", "FACEBOOK", "LINKEDIN", "TIKTOK"],
    supportedAspectRatios: ["4:5"],
  },
  requirements: {
    minImages: 3,
    maxImages: 3,
    supportsNoImage: false,
    requiresLogo: false,
    requiredFields: ["headline", "supportingText"],
  },
  textConstraints: {
    headlineMaxCharacters: 38,
    headlineMaxLines: 3,
    supportingTextMaxCharacters: 90,
    supportingTextMaxLines: 4,
    ctaMaxCharacters: 0,
  },
  assetConstraints: {
    preferredAspectRatios: ["4:5", "1:1"],
    minimumWidth: 600,
    minimumHeight: 600,
    allowAiGenerated: false,
  },
  assetSlots: [
    {
      name: "heroImage",
      required: true,
      minimumWidth: 600,
      minimumHeight: 600,
      preferredAspectRatio: "4:5",
      cropMode: "COVER",
      focalArea: { x: 0.5, y: 0.5 },
      supportsTransparentBackground: false,
      requiresAuthenticMedia: true,
      allowAiGenerated: false,
    },
    {
      name: "beforeImage",
      required: true,
      minimumWidth: 600,
      minimumHeight: 600,
      preferredAspectRatio: "4:5",
      cropMode: "COVER",
      focalArea: { x: 0.5, y: 0.5 },
      supportsTransparentBackground: false,
      requiresAuthenticMedia: true,
      allowAiGenerated: false,
    },
    {
      name: "afterImage",
      required: true,
      minimumWidth: 600,
      minimumHeight: 600,
      preferredAspectRatio: "4:5",
      cropMode: "COVER",
      focalArea: { x: 0.5, y: 0.5 },
      supportsTransparentBackground: false,
      requiresAuthenticMedia: true,
      allowAiGenerated: false,
    },
  ],
  layout: {
    width: 1080,
    height: 1350,
    renderer: "SHARP_SVG",
    rendererKey: "before_after_proof_grid",
    definitionPath:
      "lib/templates/final-approved/organic-social/template-definitions.ts",
  },
  tags: ["provider:internal", "proof", "before-after", "approved"],
  status: "APPROVED",
};

export const organicSocialTemplateDefinitions: CreativeTemplateDefinition[] = [
  beforeAfterProofGrid01,
  ...onboardingTemplateDefinitions,
];
