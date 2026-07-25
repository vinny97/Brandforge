import { z } from "zod";

export const workspaceRoles = [
  "owner",
  "admin",
  "editor",
  "reviewer",
  "viewer",
] as const;
export type WorkspaceRole = (typeof workspaceRoles)[number];

export const creativeTypes = [
  "image_post",
  "story",
  "carousel",
  "short_reel",
  "animated_story",
  "text_post",
] as const;
export type CreativeType = (typeof creativeTypes)[number];

export const platforms = [
  "instagram",
  "facebook",
  "linkedin",
  "tiktok",
] as const;
export type Platform = (typeof platforms)[number];

export const outputFormats = {
  instagram_square: { width: 1080, height: 1080 },
  instagram_portrait: { width: 1080, height: 1350 },
  instagram_story: { width: 1080, height: 1920 },
  linkedin_square: { width: 1200, height: 1200 },
  facebook_landscape: { width: 1200, height: 630 },
} as const;
export type OutputFormat = keyof typeof outputFormats;

export const brandProfileSchema = z.object({
  name: z.string().min(1).max(160),
  industry: z.string().max(160).nullable(),
  shortDescription: z.string().max(500).nullable(),
  longDescription: z.string().max(4000).nullable(),
  mission: z.string().max(1000).nullable(),
  valueProposition: z.string().max(1200).nullable(),
  audiences: z
    .array(
      z.object({
        name: z.string().min(1).max(160),
        description: z.string().max(1000),
        pains: z.array(z.string().max(300)).max(10),
        desires: z.array(z.string().max(300)).max(10),
        objections: z.array(z.string().max(300)).max(10),
        confidence: z.number().min(0).max(1),
        sourceIds: z.array(z.string().uuid()),
      }),
    )
    .max(12),
  products: z
    .array(
      z.object({
        name: z.string().min(1).max(200),
        description: z.string().max(2000),
        url: z.string().url().nullable(),
        priceText: z.string().max(100).nullable(),
        benefits: z.array(z.string().max(300)).max(12),
        features: z.array(z.string().max(300)).max(20),
        approvedClaims: z.array(z.string().max(500)).max(20),
        sourceIds: z.array(z.string().uuid()),
      }),
    )
    .max(100),
  services: z
    .array(
      z.object({
        name: z.string().min(1).max(200),
        description: z.string().max(2000),
        url: z.string().url().nullable(),
        benefits: z.array(z.string().max(300)).max(12),
        approvedClaims: z.array(z.string().max(500)).max(20),
        sourceIds: z.array(z.string().uuid()),
      }),
    )
    .max(100),
  differentiators: z
    .array(
      z.object({
        value: z.string().max(500),
        confidence: z.number().min(0).max(1),
        sourceIds: z.array(z.string().uuid()),
      }),
    )
    .max(20),
  proofPoints: z
    .array(
      z.object({
        type: z.enum([
          "testimonial",
          "statistic",
          "award",
          "certification",
          "guarantee",
          "customer_quote",
          "review",
        ]),
        value: z.string().max(1000),
        confidence: z.number().min(0).max(1),
        sourceIds: z.array(z.string().uuid()),
      }),
    )
    .max(50),
  voice: z.object({
    summary: z.string().max(1000),
    attributes: z.array(z.string().max(80)).max(3),
    preferredPhrases: z.array(z.string().max(160)).max(20),
    bannedPhrases: z.array(z.string().max(160)).max(20),
  }),
  visual: z.object({
    colours: z.array(z.string().regex(/^#[0-9a-f]{6}$/i)).max(8),
    headingFont: z.string().max(100).nullable(),
    bodyFont: z.string().max(100).nullable(),
    style: z.string().max(500).nullable(),
    logoUrls: z.array(z.string().url()).max(10),
  }),
  socialUrls: z.array(z.string().url()).max(12),
  suggestedPillars: z
    .array(
      z.object({
        name: z.string().max(120),
        description: z.string().max(500),
        targetPercentage: z.number().int().min(0).max(100),
      }),
    )
    .min(3)
    .max(6),
  confidence: z.number().min(0).max(1),
  incomplete: z.array(z.string().max(200)).max(30),
});
export type BrandProfile = z.infer<typeof brandProfileSchema>;

export const contentIdeaSchema = z.object({
  title: z.string().min(1).max(160),
  hook: z.string().max(300),
  description: z.string().max(1000),
  objective: z.string().max(100),
  contentPillar: z.string().max(120),
  suggestedFormat: z.enum(creativeTypes),
  recipeKey: z.string().max(120),
  rationale: z.string().max(600),
  expectedAssets: z.array(z.string().max(120)).max(8),
  freshnessScore: z.number().min(0).max(100),
});
export const contentIdeasSchema = z.object({
  ideas: z.array(contentIdeaSchema).min(3).max(12),
});

export const platformCopySchema = z.object({
  variants: z
    .array(
      z.object({
        platform: z.enum(platforms),
        caption: z.string().max(3000),
        hashtags: z.array(z.string().max(80)).max(30),
        altText: z.string().max(1000),
      }),
    )
    .min(1)
    .max(4),
});

export const creativeBriefSchema = z.object({
  title: z.string().max(160),
  objective: z.string().max(160),
  audience: z.string().max(500),
  contentPillar: z.string().max(120),
  recipeKey: z.string().max(120),
  creativeType: z.enum(creativeTypes),
  outputFormat: z.string().max(80),
  hook: z.string().max(300),
  keyMessage: z.string().max(1000),
  headline: z.string().max(120),
  supportingCopy: z.string().max(500),
  callToAction: z.string().max(120),
  visualConcept: z.string().max(1500),
  approvedClaimsUsed: z.array(z.string().max(500)).max(10),
  sourceFactIds: z.array(z.string().uuid()).max(30),
  sourceAssetIds: z.array(z.string().uuid()).max(20),
  generationPrompt: z.string().max(4000),
  negativeConstraints: z.array(z.string().max(300)).max(30),
});
export type CreativeBrief = z.infer<typeof creativeBriefSchema>;

export const carouselPlanSchema = z.object({
  slides: z
    .array(
      z.object({
        type: z.enum(["hook", "content", "proof", "cta"]),
        headline: z.string().max(100),
        body: z.string().max(500),
        callToAction: z.string().max(120).nullable(),
        layoutVariant: z.string().max(80),
        visualDirection: z.string().max(700),
      }),
    )
    .min(3)
    .max(10),
});

export const reelPlanSchema = z.object({
  composition: z.enum([
    "animated_offer",
    "product_spotlight",
    "service_spotlight",
    "three_quick_tips",
    "testimonial",
    "carousel_to_reel",
  ]),
  motionStyle: z.enum(["minimal", "bold", "premium", "playful"]),
  fps: z.union([z.literal(24), z.literal(30)]),
  scenes: z
    .array(
      z.object({
        type: z.string().max(80),
        durationFrames: z.number().int().min(12).max(300),
        headline: z.string().max(100),
        body: z.string().max(300),
        motionPreset: z.string().max(80),
        transitionPreset: z.string().max(80),
        sourceAssetIds: z.array(z.string().uuid()).max(8),
      }),
    )
    .min(2)
    .max(12),
  callToAction: z.string().max(120),
});

export const campaignPlanSchema = z.object({
  concept: z.string().max(500),
  keyMessage: z.string().max(1000),
  audienceStrategy: z.string().max(1000),
  creativeDirection: z.string().max(1500),
  pillarMix: z.record(z.string(), z.number().min(0).max(100)),
  items: z
    .array(
      z.object({
        sequenceNumber: z.number().int().positive(),
        title: z.string().max(160),
        objective: z.string().max(160),
        platform: z.enum(platforms),
        creativeType: z.enum(creativeTypes),
        recipeKey: z.string().max(120),
        plannedOffsetDays: z.number().int().min(0).max(365),
        brief: z.string().max(1200),
      }),
    )
    .min(1)
    .max(50),
});

export const creativeEvaluationSchema = z.object({
  categories: z
    .array(
      z.object({
        category: z.enum([
          "brand_alignment",
          "copy_quality",
          "visual_quality",
          "claim_safety",
          "platform_compliance",
          "duplication",
        ]),
        score: z.number().min(0).max(100),
        passed: z.boolean(),
        issues: z.array(z.string().max(500)).max(20),
        recommendations: z.array(z.string().max(500)).max(20),
      }),
    )
    .min(1),
  overallScore: z.number().min(0).max(100),
  passed: z.boolean(),
});

export const generationQualitySchema = z.enum(["draft", "standard", "premium"]);
export type GenerationQuality = z.infer<typeof generationQualitySchema>;

export function providerQuality(quality: GenerationQuality) {
  return ({ draft: "low", standard: "medium", premium: "high" } as const)[
    quality
  ];
}
