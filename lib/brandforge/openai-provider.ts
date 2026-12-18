import OpenAI, { toFile } from "openai";
import { z, type ZodType } from "zod";
import {
  brandProfileSchema,
  campaignPlanSchema,
  carouselPlanSchema,
  contentIdeasSchema,
  creativeBriefSchema,
  creativeEvaluationSchema,
  platformCopySchema,
  providerQuality,
  reelPlanSchema,
} from "./domain";
import type {
  CreativeImageProvider,
  CreativeIntelligenceProvider,
  ProviderResult,
} from "./providers";
import { BrandForgeError } from "./errors";
import { buildPrompt, imageArtDirection } from "./prompts";

type OpenAIConfig = {
  apiKey: string;
  textModel: string;
  imageModel: string;
  qaModel: string;
  maxRetries: number;
  timeoutMs: number;
};

let client: OpenAI | null = null;
let clientFingerprint = "";

export function getOpenAIConfig(
  env: NodeJS.ProcessEnv = process.env,
): OpenAIConfig {
  const apiKey = env.OPENAI_API_KEY?.trim();
  const openRouterKey = env.OPENROUTER_API_KEY?.trim();
  // Text planning uses OpenRouter primary via completeStructuredJson.
  // OpenAI key is only required for direct OpenAI fallback / image helpers.
  if (!apiKey && !(openRouterKey && openRouterKey.length >= 20))
    throw new BrandForgeError(
      "openai_configuration",
      "OPENROUTER_API_KEY or OPENAI_API_KEY is missing.",
      false,
      "No text provider is configured for this workspace.",
    );
  return {
    apiKey: apiKey || "openrouter-primary",
    textModel: env.OPENAI_TEXT_MODEL || "gpt-5.6",
    imageModel: env.OPENAI_IMAGE_MODEL || "gpt-image-2",
    qaModel: env.OPENAI_QA_MODEL || env.OPENAI_TEXT_MODEL || "gpt-5.6",
    maxRetries: Math.min(5, Math.max(0, Number(env.OPENAI_MAX_RETRIES || 2))),
    timeoutMs: Math.min(
      300000,
      Math.max(5000, Number(env.OPENAI_REQUEST_TIMEOUT_MS || 120000)),
    ),
  };
}

export function getOpenAIClient(config = getOpenAIConfig()) {
  if (!config.apiKey || config.apiKey === "openrouter-primary") {
    throw new BrandForgeError(
      "openai_configuration",
      "OPENAI_API_KEY is missing.",
      false,
      "OpenAI is not configured for this workspace.",
    );
  }
  const fingerprint = `${config.apiKey.slice(-6)}:${config.timeoutMs}`;
  if (!client || clientFingerprint !== fingerprint) {
    client = new OpenAI({
      apiKey: config.apiKey,
      timeout: config.timeoutMs,
      maxRetries: 0,
    });
    clientFingerprint = fingerprint;
  }
  return client;
}

function isTransient(error: unknown) {
  const status =
    typeof error === "object" && error && "status" in error
      ? Number((error as { status?: unknown }).status)
      : 0;
  return status === 408 || status === 409 || status === 429 || status >= 500;
}

async function withRetry<T>(config: OpenAIConfig, operation: () => Promise<T>) {
  let last: unknown;
  for (let attempt = 0; attempt <= config.maxRetries; attempt++) {
    try {
      return await operation();
    } catch (error) {
      last = error;
      if (!isTransient(error) || attempt >= config.maxRetries) break;
      await new Promise((resolve) =>
        setTimeout(
          resolve,
          Math.min(5000, 300 * 2 ** attempt + Math.floor(Math.random() * 100)),
        ),
      );
    }
  }
  throw last;
}

function usage(response: {
  usage?: {
    input_tokens?: number;
    output_tokens?: number;
    total_tokens?: number;
  };
}) {
  return response.usage
    ? {
        inputTokens: response.usage.input_tokens,
        outputTokens: response.usage.output_tokens,
        totalTokens: response.usage.total_tokens,
      }
    : undefined;
}

function providerImageSize(width: number, height: number) {
  if (Math.abs(width - height) / Math.max(width, height) < 0.12)
    return "1024x1024" as const;
  return height > width ? ("1024x1536" as const) : ("1536x1024" as const);
}

export class OpenAICreativeIntelligenceProvider implements CreativeIntelligenceProvider {
  constructor(private readonly config = getOpenAIConfig()) {}

  private async structured<T>(
    name: string,
    schema: ZodType<T>,
    promptData: ReturnType<typeof buildPrompt>,
    model = this.config.textModel,
  ): Promise<ProviderResult<T>> {
    try {
      const { completeStructuredJson } = await import(
        "@/lib/ai/structured-completion"
      );
      // OpenRouter is primary inside completeStructuredJson when configured.
      const completed = await completeStructuredJson({
        schema,
        schemaName: name,
        system:
          "You are a BrandForge structured planning model. Follow the user prompt exactly and return only valid schema data.",
        user: promptData.prompt,
        openAiModel: model,
      });
      return {
        data: completed.data,
        provider: completed.provider,
        model: completed.model,
        promptHash: promptData.hash,
        promptTemplateVersion: promptData.templateVersion,
        outputSchemaVersion: promptData.schemaVersion,
      };
    } catch (error) {
      if (error instanceof BrandForgeError) throw error;
      throw new BrandForgeError(
        "creative_planning",
        "Structured planning request failed.",
        isTransient(error),
        "BrandForge could not prepare that plan. Please retry.",
        { cause: error },
      );
    }
  }

  generateBrandProfile(
    input: Parameters<CreativeIntelligenceProvider["generateBrandProfile"]>[0],
  ) {
    return this.structured(
      "brand_profile",
      brandProfileSchema,
      buildPrompt({
        systemRole:
          "You are BrandForge's brand research analyst. Extract only evidence-grounded brand intelligence and preserve source IDs.",
        explicitInstructions: input.manualContext
          ? [input.manualContext]
          : undefined,
        sourceEvidence: input.sources,
        outputInstruction:
          "Return the complete BrandProfile schema. Prioritise the canonical homepage page description and hero positioning when identifying what the business does. Treat navigation labels, calls to action, footer text, testimonials, and uncorroborated case-study or template content as noise, not products or services. Industry must be a concise category of at most 7 words, not a slogan or description. shortDescription must be one clear sentence of at most 160 characters that states the customer, core offering, and main workflow or outcome; do not assemble it from disconnected feature labels. Audience descriptions must identify who buys or uses the product and must not repeat the business description. Use null or incomplete markers when evidence is absent. Do not invent claims, prices, awards, customers, calls to action, or brand colours.",
      }),
    );
  }

  generateContentIdeas(
    input: Parameters<CreativeIntelligenceProvider["generateContentIdeas"]>[0],
  ) {
    const adaptive = input.adaptiveContext;
    const inferredFacts = adaptive
      ? [
          {
            key: "Business dissection",
            value: `${adaptive.venueArchetype.replaceAll("_", " ")}${adaptive.countryCode ? ` (${adaptive.countryCode})` : ""}`,
            confidence: 0.9,
          },
          ...adaptive.sportsTriggers.map((value) => ({
            key: "Live sports trigger",
            value,
            confidence: 0.95,
          })),
          ...adaptive.weatherTriggers.map((value) => ({
            key: "Weather trigger",
            value,
            confidence: 0.9,
          })),
          ...adaptive.seasonalTriggers.map((value) => ({
            key: "Seasonal trigger",
            value,
            confidence: 0.9,
          })),
          ...adaptive.opportunityTriggers.map((value) => ({
            key: "Ranked opportunity",
            value,
            confidence: 0.85,
          })),
        ]
      : undefined;

    const learnedPreferences = adaptive
      ? [
          ...adaptive.learningGuidance.map((instruction) => ({
            instruction,
            confidence: 0.85,
          })),
          ...(adaptive.preferredFormats.length
            ? [
                {
                  instruction: `Favour these proven formats while keeping variety: ${adaptive.preferredFormats.join(", ")}.`,
                  confidence: 0.8,
                },
              ]
            : []),
          ...(adaptive.avoidRecipes.length
            ? [
                {
                  instruction: `Avoid these previously dismissed recipe keys: ${adaptive.avoidRecipes.join(", ")}.`,
                  confidence: 0.85,
                },
              ]
            : []),
        ]
      : undefined;

    return this.structured(
      "content_ideas",
      contentIdeasSchema,
      buildPrompt({
        systemRole:
          "You are BrandForge's adaptive content strategist. Dissect the business model, verified menu/offerings, local market, and live context (sports fixtures, weather, seasons) to recommend timely, non-repetitive ideas.",
        explicitInstructions: adaptive?.groundingRules,
        confirmedFacts: [{ key: "Brand Brain", value: input.brandContext }],
        inferredFacts,
        learnedPreferences,
        recentContent: input.recentContent,
        outputInstruction: `Return ${input.count ?? 6} ideas using the ContentIdeas schema. Ground each idea's rationale ("Why now") in the live context triggers, verified offerings, or learned preferences when applicable.`,
      }),
    );
  }

  generateCampaignStrategy(
    input: Parameters<
      CreativeIntelligenceProvider["generateCampaignStrategy"]
    >[0],
  ) {
    return this.structured(
      "campaign_plan",
      campaignPlanSchema,
      buildPrompt({
        systemRole:
          "You are BrandForge's campaign planner. Build a coherent, varied plan that can be generated with controlled concurrency.",
        confirmedFacts: [{ key: "Brand Brain", value: input.brandContext }],
        userBrief: input.brief,
        platformRules: [
          `Platforms: ${input.platforms.join(", ")}`,
          `Exactly ${input.size} items`,
        ],
        outputInstruction:
          "Return the CampaignPlan schema. Every commercial detail must come from the brief or Brand Brain.",
      }),
    );
  }

  generateCreativeBrief(
    input: Parameters<CreativeIntelligenceProvider["generateCreativeBrief"]>[0],
  ) {
    return this.structured(
      "creative_brief",
      creativeBriefSchema,
      buildPrompt({
        systemRole:
          "You are BrandForge's Creative Director. Translate the request into a production-safe structured brief.",
        confirmedFacts: [{ key: "Brand Brain", value: input.brandContext }],
        userBrief: input.brief,
        recipeRules: input.recipeKey
          ? [`Use recipe ${input.recipeKey}`]
          : undefined,
        platformRules: [
          `Platforms: ${input.platforms.join(", ")}`,
          input.creativeType
            ? `Requested format: ${input.creativeType}`
            : "Choose the strongest format and explain it in the brief.",
        ],
        visualRules: [
          "Essential text, logos, prices, CTAs and legal copy will be rendered deterministically.",
          "Image generation is for supporting imagery and backgrounds.",
        ],
        outputInstruction:
          "Return the CreativeBrief schema with traceable claims and source IDs.",
      }),
    );
  }

  generateCarouselPlan(
    input: Parameters<CreativeIntelligenceProvider["generateCarouselPlan"]>[0],
  ) {
    return this.structured(
      "carousel_plan",
      carouselPlanSchema,
      buildPrompt({
        systemRole:
          "You are BrandForge's carousel editor. Create a clear narrative with varied but coherent slide compositions.",
        confirmedFacts: [
          { key: "Creative brief", value: JSON.stringify(input.brief) },
        ],
        explicitInstructions: [`Use ${input.slides ?? 6} slides.`],
        outputInstruction:
          "Return the CarouselPlan schema with a hook, useful content, and a final CTA.",
      }),
    );
  }

  generateReelPlan(
    input: Parameters<CreativeIntelligenceProvider["generateReelPlan"]>[0],
  ) {
    return this.structured(
      "reel_plan",
      reelPlanSchema,
      buildPrompt({
        systemRole:
          "You are BrandForge's motion director. Plan a muted-safe 5–20 second vertical Reel using images, screenshots, text, and logos.",
        confirmedFacts: [
          { key: "Creative brief", value: JSON.stringify(input.brief) },
        ],
        visualRules: [
          "Use readable safe zones and restrained motion.",
          "Do not depend on generative video.",
        ],
        outputInstruction: "Return the ReelPlan schema.",
      }),
    );
  }

  generatePlatformCopy(
    input: Parameters<CreativeIntelligenceProvider["generatePlatformCopy"]>[0],
  ) {
    return this.structured(
      "platform_copy",
      platformCopySchema,
      buildPrompt({
        systemRole:
          "You are BrandForge's senior social copywriter. Adapt one idea to each platform without duplicating captions blindly.",
        confirmedFacts: [
          { key: "Brand Brain", value: input.brandContext },
          { key: "Creative brief", value: JSON.stringify(input.brief) },
        ],
        platformRules: input.platforms.map(
          (platform) => `Create native copy for ${platform}.`,
        ),
        outputInstruction:
          "Return PlatformCopy with exactly one variant per requested platform.",
      }),
    );
  }

  regenerateCopy(
    input: Parameters<CreativeIntelligenceProvider["regenerateCopy"]>[0],
  ) {
    return this.structured(
      "platform_copy_revision",
      platformCopySchema,
      buildPrompt({
        systemRole: "You are BrandForge's senior social copy editor.",
        confirmedFacts: [
          { key: "Brand Brain", value: input.brandContext },
          { key: "Current copy", value: JSON.stringify(input.current) },
        ],
        explicitInstructions: [input.instruction],
        outputInstruction: "Return the complete revised PlatformCopy schema.",
      }),
    );
  }

  evaluateCreative(
    input: Parameters<CreativeIntelligenceProvider["evaluateCreative"]>[0],
  ) {
    return this.structured(
      "creative_evaluation",
      creativeEvaluationSchema,
      buildPrompt({
        systemRole:
          "You are BrandForge's conservative creative QA reviewer. Flag unsupported claims and brand drift.",
        confirmedFacts: [
          { key: "Brand Brain", value: input.brandContext },
          { key: "Brief", value: JSON.stringify(input.brief) },
          { key: "Copy", value: JSON.stringify(input.copy) },
        ],
        explicitInstructions: input.deterministicIssues.map(
          (issue) => `Deterministic issue: ${issue}`,
        ),
        outputInstruction:
          "Return CreativeEvaluation. A claim-safety failure must make passed false.",
      }),
      this.config.qaModel,
    );
  }

  summariseBrandLearning(
    input: Parameters<
      CreativeIntelligenceProvider["summariseBrandLearning"]
    >[0],
  ) {
    const schema = z.object({
      summary: z.string().max(1200),
      candidates: z
        .array(
          z.object({
            key: z.string().max(120),
            value: z.unknown(),
            confidence: z.number().min(0).max(1),
          }),
        )
        .max(20),
    });
    return this.structured(
      "brand_learning",
      schema,
      buildPrompt({
        systemRole:
          "You are BrandForge's brand preference analyst. Infer only content-related preferences and require repeated evidence for high confidence.",
        confirmedFacts: [
          { key: "Brand Brain", value: input.brandContext },
          { key: "Learning events", value: JSON.stringify(input.events) },
        ],
        outputInstruction:
          "Return a concise summary and preference candidates.",
      }),
    );
  }
}

export class OpenAICreativeImageProvider implements CreativeImageProvider {
  constructor(
    private readonly config = getOpenAIConfig(),
    private readonly openai = getOpenAIClient(config),
  ) {}

  async generateImage(
    input: Parameters<CreativeImageProvider["generateImage"]>[0],
  ) {
    try {
      const response = await withRetry(this.config, () =>
        this.openai.images.generate({
          model: this.config.imageModel,
          prompt: input.prompt,
          size: providerImageSize(input.width, input.height),
          quality: providerQuality(input.quality),
          output_format: "png",
          n: 1,
        }),
      );
      const encoded = response.data?.[0]?.b64_json;
      if (!encoded) throw new Error("missing_image_data");
      return {
        data: {
          bytes: Buffer.from(encoded, "base64"),
          mimeType: "image/png" as const,
          width: input.width,
          height: input.height,
        },
        provider: "openai",
        model: this.config.imageModel,
        requestId: response._request_id ?? undefined,
      };
    } catch (error) {
      throw new BrandForgeError(
        "image_generation",
        "OpenAI image generation failed.",
        isTransient(error),
        "The supporting image could not be generated. Try revising the visual direction.",
        { cause: error },
      );
    }
  }

  async editImage(input: Parameters<CreativeImageProvider["editImage"]>[0]) {
    try {
      const images = await Promise.all(
        input.images.map((image) =>
          toFile(Buffer.from(image.bytes), image.filename, {
            type: image.mimeType,
          }),
        ),
      );
      const response = await withRetry(this.config, () =>
        this.openai.images.edit({
          model: this.config.imageModel,
          image: images,
          prompt: input.prompt,
          size: providerImageSize(input.width, input.height),
          quality: providerQuality(input.quality),
          output_format: "png",
          n: 1,
        }),
      );
      const encoded = response.data?.[0]?.b64_json;
      if (!encoded) throw new Error("missing_image_data");
      return {
        data: {
          bytes: Buffer.from(encoded, "base64"),
          mimeType: "image/png" as const,
          width: input.width,
          height: input.height,
        },
        provider: "openai",
        model: this.config.imageModel,
        requestId: response._request_id ?? undefined,
      };
    } catch (error) {
      throw new BrandForgeError(
        "image_editing",
        "OpenAI image editing failed.",
        isTransient(error),
        "The reference image could not be edited safely. Try another asset.",
        { cause: error },
      );
    }
  }

  createProductScene(input: Parameters<CreativeImageProvider["editImage"]>[0]) {
    return this.editImage({
      ...input,
      prompt: imageArtDirection({
        subject: input.prompt,
        orientation: `${input.width}x${input.height}`,
        preservation: [
          "the supplied product identity, packaging, proportions, colours, and labels",
        ],
      }),
    });
  }

  createBackground(
    input: Parameters<CreativeImageProvider["generateImage"]>[0],
  ) {
    return this.generateImage({
      ...input,
      prompt: imageArtDirection({
        subject: input.prompt,
        orientation: `${input.width}x${input.height}`,
      }),
    });
  }
}
