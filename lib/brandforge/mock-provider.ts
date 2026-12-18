import sharp from "sharp";
import {
  brandProfileSchema,
  campaignPlanSchema,
  carouselPlanSchema,
  contentIdeasSchema,
  creativeBriefSchema,
  creativeEvaluationSchema,
  platformCopySchema,
  reelPlanSchema,
} from "./domain";
import type { CreativeBrief } from "./domain";
import type {
  CreativeImageProvider,
  CreativeIntelligenceProvider,
  ProviderResult,
} from "./providers";

const result = <T>(
  data: T,
  model = "brandforge-mock-v1",
): ProviderResult<T> => ({
  data,
  provider: "mock",
  model,
  requestId: `mock_${Buffer.from(JSON.stringify(data)).toString("base64url").slice(0, 18)}`,
  usage: { inputTokens: 0, outputTokens: 0, totalTokens: 0 },
  promptTemplateVersion: "brandforge-mock-1",
  outputSchemaVersion: "brandforge-v1",
});

const firstSourceIds = (sources: Array<{ id: string }>) =>
  sources.slice(0, 3).map((source) => source.id);

export class MockCreativeIntelligenceProvider implements CreativeIntelligenceProvider {
  async generateBrandProfile(
    input: Parameters<CreativeIntelligenceProvider["generateBrandProfile"]>[0],
  ) {
    const sourceIds = firstSourceIds(input.sources);
    return result(
      brandProfileSchema.parse({
        name: "Harbour & Hearth",
        industry: "Independent hospitality",
        shortDescription:
          "A neighbourhood coffee shop serving carefully sourced coffee and fresh bakes.",
        longDescription:
          "Harbour & Hearth is an independent coffee shop built around warm service, thoughtful sourcing, and a calm place to meet.",
        mission: "Make excellent coffee feel welcoming and local.",
        valueProposition: "Speciality coffee without the ceremony.",
        audiences: [
          {
            name: "Local regulars",
            description:
              "People who value quality and a welcoming daily ritual.",
            pains: ["Inconsistent coffee", "Impersonal chains"],
            desires: ["A dependable local favourite"],
            objections: ["Premium price"],
            confidence: 0.82,
            sourceIds,
          },
        ],
        products: [
          {
            name: "House espresso",
            description: "The shop's core speciality coffee.",
            url: null,
            priceText: null,
            benefits: ["Carefully sourced", "Prepared by trained baristas"],
            features: ["Rotating seasonal profile"],
            approvedClaims: [],
            sourceIds,
          },
        ],
        services: [
          {
            name: "Coffee and pastries",
            description: "Dine-in and takeaway service.",
            url: null,
            benefits: ["Quick local service"],
            approvedClaims: [],
            sourceIds,
          },
        ],
        differentiators: [
          {
            value: "Independent, neighbourhood-led experience",
            confidence: 0.78,
            sourceIds,
          },
        ],
        proofPoints: [],
        voice: {
          summary: "Warm, direct, quietly confident, and never fussy.",
          attributes: ["Warm", "Direct", "Premium"],
          preferredPhrases: ["Made for your morning"],
          bannedPhrases: ["game-changing"],
        },
        visual: {
          colours: ["#F4A261", "#1F2421", "#F7F2E8"],
          headingFont: "Inter",
          bodyFont: "Inter",
          style: "Warm editorial photography with restrained graphic framing.",
          logoUrls: [],
        },
        socialUrls: [],
        suggestedPillars: [
          {
            name: "Products",
            description: "Coffee and food worth visiting for.",
            targetPercentage: 30,
          },
          {
            name: "Education",
            description: "Approachable coffee knowledge.",
            targetPercentage: 25,
          },
          {
            name: "People",
            description: "The team and community.",
            targetPercentage: 25,
          },
          {
            name: "Brand",
            description: "Atmosphere and values.",
            targetPercentage: 20,
          },
        ],
        confidence: 0.78,
        incomplete: [
          "Confirm pricing",
          "Upload the final logo",
          "Confirm opening hours",
        ],
      }),
    );
  }

  async generateContentIdeas(
    input: Parameters<CreativeIntelligenceProvider["generateContentIdeas"]>[0],
  ) {
    const count = Math.max(3, Math.min(12, input.count ?? 6));
    const adaptive = input.adaptiveContext;
    const adaptiveEntries: Array<
      readonly [string, string, string, string, string]
    > = [];
    if (adaptive?.sportsTriggers.length) {
      adaptiveEntries.push([
        "Matchday live on the big screens",
        adaptive.sportsTriggers[0],
        "image_post",
        "matchday_fixture",
        "Events",
      ] as const);
    }
    if (adaptive?.weatherTriggers.length) {
      adaptiveEntries.push([
        "Today's weather calls for this",
        adaptive.weatherTriggers[0],
        "story",
        "weather_spotlight",
        "Seasonal",
      ] as const);
    }
    if (adaptive?.seasonalTriggers.length) {
      adaptiveEntries.push([
        "Seasonal spotlight from our menu",
        adaptive.seasonalTriggers[0],
        "carousel",
        "seasonal_special",
        "Seasonal",
      ] as const);
    }
    const base: Array<readonly [string, string, string, string, string]> = [
      ...adaptiveEntries,
      [
        "Your morning, made properly",
        "A product-first image that turns the daily coffee ritual into a clear reason to visit.",
        "image_post",
        "product_spotlight",
        "Products",
      ],
      [
        "Three signs of a balanced espresso",
        "An approachable educational carousel that helps customers notice quality.",
        "carousel",
        "three_quick_tips",
        "Education",
      ],
      [
        "Meet the hands behind the cup",
        "A warm team story using real customer-supplied photography.",
        "short_reel",
        "meet_the_team",
        "People",
      ],
      [
        "What makes this week’s roast different",
        "A product spotlight grounded in approved tasting notes.",
        "story",
        "product_spotlight",
        "Products",
      ],
      [
        "From quiet morning to lunch rush",
        "A behind-the-scenes Reel using uploaded venue and team assets.",
        "short_reel",
        "behind_the_scenes",
        "Brand",
      ],
      [
        "The question we hear most",
        "A useful FAQ post that answers one real customer objection.",
        "carousel",
        "faq",
        "Education",
      ],
    ] as const;
    return result(
      contentIdeasSchema.parse({
        ideas: Array.from({ length: count }, (_, index) => {
          const item = base[index % base.length];
          return {
            title: item[0],
            hook: item[0],
            description: item[1],
            objective: index % 2 ? "engagement" : "awareness",
            contentPillar: item[4],
            suggestedFormat: item[2],
            recipeKey: item[3],
            rationale:
              "Balances the recent feed and uses confirmed Brand Brain context.",
            expectedAssets:
              item[2] === "short_reel"
                ? ["2–4 real images"]
                : ["one strong image"],
            freshnessScore: 92 - index * 4,
          };
        }),
      }),
    );
  }

  async generateCampaignStrategy(
    input: Parameters<
      CreativeIntelligenceProvider["generateCampaignStrategy"]
    >[0],
  ) {
    const kinds = ["image_post", "story", "carousel", "short_reel"] as const;
    return result(
      campaignPlanSchema.parse({
        concept: "One clear idea, told from discovery through proof to action.",
        keyMessage: input.brief.slice(0, 500),
        audienceStrategy:
          "Lead with relevance, answer objections, then offer a low-friction next step.",
        creativeDirection:
          "Dark editorial framing, warm product imagery, exact deterministic type, and restrained motion.",
        pillarMix: { product: 35, education: 25, proof: 20, brand: 20 },
        items: Array.from({ length: input.size }, (_, index) => ({
          sequenceNumber: index + 1,
          title: `Campaign piece ${index + 1}`,
          objective:
            index === input.size - 1
              ? "conversion"
              : index % 2
                ? "engagement"
                : "awareness",
          platform: input.platforms[index % input.platforms.length],
          creativeType: kinds[index % kinds.length],
          recipeKey:
            kinds[index % kinds.length] === "carousel"
              ? "listicle_carousel"
              : kinds[index % kinds.length] === "short_reel"
                ? "product_reel"
                : "product_spotlight",
          plannedOffsetDays: index * 2,
          brief: `Develop angle ${index + 1} from the approved campaign brief without repeating earlier hooks.`,
        })),
      }),
    );
  }

  async generateCreativeBrief(
    input: Parameters<CreativeIntelligenceProvider["generateCreativeBrief"]>[0],
  ) {
    const creativeType = (
      input.creativeType &&
      [
        "image_post",
        "story",
        "carousel",
        "short_reel",
        "animated_story",
        "text_post",
      ].includes(input.creativeType)
        ? input.creativeType
        : "image_post"
    ) as CreativeBrief["creativeType"];
    return result(
      creativeBriefSchema.parse({
        title: "Made for your morning",
        objective: "awareness",
        audience:
          "Local customers looking for a dependable, high-quality daily ritual.",
        contentPillar: "Products",
        recipeKey: input.recipeKey || "product_spotlight",
        creativeType,
        outputFormat:
          creativeType === "story" || creativeType === "short_reel"
            ? "instagram_story"
            : "instagram_portrait",
        hook: "Your morning, made properly.",
        keyMessage: input.brief,
        headline: "Made for your morning.",
        supportingCopy: "Speciality coffee, served without the ceremony.",
        callToAction: "Visit us today",
        visualConcept:
          "A warm, editorial close-up with generous negative space and exact brand framing.",
        approvedClaimsUsed: [],
        sourceFactIds: [],
        sourceAssetIds: [],
        generationPrompt:
          "Warm editorial coffee photography, early morning window light, rich texture, premium but welcoming, negative space above the subject.",
        negativeConstraints: [
          "no generated logo",
          "no headline text in the image",
          "no price",
          "no watermark",
        ],
      }),
    );
  }

  async generateCarouselPlan(
    input: Parameters<CreativeIntelligenceProvider["generateCarouselPlan"]>[0],
  ) {
    const count = Math.max(3, Math.min(10, input.slides ?? 6));
    return result(
      carouselPlanSchema.parse({
        slides: Array.from({ length: count }, (_, index) => ({
          type: index === 0 ? "hook" : index === count - 1 ? "cta" : "content",
          headline:
            index === 0
              ? input.brief.headline
              : index === count - 1
                ? input.brief.callToAction
                : `Point ${index}`,
          body:
            index === 0
              ? input.brief.supportingCopy
              : index === count - 1
                ? "Save this for your next visit."
                : `One concise, useful supporting idea for slide ${index + 1}.`,
          callToAction: index === count - 1 ? input.brief.callToAction : null,
          layoutVariant: ["hero", "split", "numbered", "quote"][index % 4],
          visualDirection:
            "Use a consistent system with a distinct composition for this slide.",
        })),
      }),
    );
  }

  async generateReelPlan(
    input: Parameters<CreativeIntelligenceProvider["generateReelPlan"]>[0],
  ) {
    return result(
      reelPlanSchema.parse({
        composition: input.brief.recipeKey.includes("service")
          ? "service_spotlight"
          : "product_spotlight",
        motionStyle: "premium",
        fps: 30,
        scenes: [
          {
            type: "hook",
            durationFrames: 45,
            headline: input.brief.headline,
            body: "",
            motionPreset: "rise",
            transitionPreset: "fade",
            sourceAssetIds: input.brief.sourceAssetIds,
          },
          {
            type: "message",
            durationFrames: 75,
            headline: input.brief.keyMessage.slice(0, 80),
            body: input.brief.supportingCopy,
            motionPreset: "pan",
            transitionPreset: "wipe",
            sourceAssetIds: input.brief.sourceAssetIds,
          },
          {
            type: "cta",
            durationFrames: 45,
            headline: input.brief.callToAction,
            body: "",
            motionPreset: "scale",
            transitionPreset: "fade",
            sourceAssetIds: [],
          },
        ],
        callToAction: input.brief.callToAction,
      }),
    );
  }

  async generatePlatformCopy(
    input: Parameters<CreativeIntelligenceProvider["generatePlatformCopy"]>[0],
  ) {
    return result(
      platformCopySchema.parse({
        variants: input.platforms.map((platform) => ({
          platform,
          caption:
            platform === "linkedin"
              ? `${input.brief.keyMessage}\n\n${input.brief.supportingCopy}`
              : `${input.brief.hook}\n\n${input.brief.supportingCopy}`,
          hashtags:
            platform === "linkedin"
              ? ["#BrandBuilding"]
              : ["#IndependentBusiness", "#MadeLocally"],
          altText: `Brand creative featuring ${input.brief.visualConcept.toLowerCase()}`,
        })),
      }),
    );
  }

  async regenerateCopy(
    input: Parameters<CreativeIntelligenceProvider["regenerateCopy"]>[0],
  ) {
    return result(
      platformCopySchema.parse({
        variants: input.current.variants.map((variant) => ({
          ...variant,
          caption: `${variant.caption}\n\nRevision: ${input.instruction}`.slice(
            0,
            3000,
          ),
        })),
      }),
    );
  }

  async evaluateCreative(
    input: Parameters<CreativeIntelligenceProvider["evaluateCreative"]>[0],
  ) {
    const categories = [
      "brand_alignment",
      "copy_quality",
      "visual_quality",
      "claim_safety",
      "platform_compliance",
      "duplication",
    ] as const;
    const score = input.deterministicIssues.length ? 72 : 92;
    return result(
      creativeEvaluationSchema.parse({
        categories: categories.map((category) => ({
          category,
          score,
          passed: score >= 80,
          issues: input.deterministicIssues,
          recommendations: input.deterministicIssues.length
            ? ["Resolve deterministic issues before approval."]
            : [],
        })),
        overallScore: score,
        passed: score >= 80,
      }),
    );
  }

  async summariseBrandLearning(
    input: Parameters<
      CreativeIntelligenceProvider["summariseBrandLearning"]
    >[0],
  ) {
    return result({
      summary: `Reviewed ${input.events.length} content decisions. Preferences remain tentative until repeated or explicitly confirmed.`,
      candidates:
        input.events.length >= 2
          ? [{ key: "caption_length", value: "short", confidence: 0.64 }]
          : [],
    });
  }
}

export class MockCreativeImageProvider implements CreativeImageProvider {
  private async make(input: {
    prompt: string;
    width: number;
    height: number;
    quality: string;
  }) {
    const hash = [...input.prompt].reduce(
      (sum, character) => (sum * 31 + character.charCodeAt(0)) >>> 0,
      2166136261,
    );
    const hue = hash % 360;
    const svg = `<svg width="${input.width}" height="${input.height}" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g" x1="0" x2="1" y1="0" y2="1"><stop stop-color="hsl(${hue} 36% 24%)"/><stop offset="1" stop-color="hsl(${(hue + 44) % 360} 48% 9%)"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><circle cx="${input.width * 0.72}" cy="${input.height * 0.36}" r="${Math.min(input.width, input.height) * 0.28}" fill="hsla(${(hue + 20) % 360} 76% 62% / .5)"/><path d="M0 ${input.height * 0.78} Q ${input.width * 0.45} ${input.height * 0.52} ${input.width} ${input.height * 0.74} V ${input.height} H0Z" fill="rgba(255,255,255,.10)"/></svg>`;
    const bytes = await sharp(Buffer.from(svg)).png().toBuffer();
    return result(
      {
        bytes,
        mimeType: "image/png" as const,
        width: input.width,
        height: input.height,
      },
      `mock-image-${input.quality}`,
    );
  }
  generateImage(input: Parameters<CreativeImageProvider["generateImage"]>[0]) {
    return this.make(input);
  }
  editImage(input: Parameters<CreativeImageProvider["editImage"]>[0]) {
    return this.make(input);
  }
  createProductScene(input: Parameters<CreativeImageProvider["editImage"]>[0]) {
    return this.make(input);
  }
  createBackground(
    input: Parameters<CreativeImageProvider["generateImage"]>[0],
  ) {
    return this.make(input);
  }
}
