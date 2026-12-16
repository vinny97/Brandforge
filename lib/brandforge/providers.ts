import type { AdaptiveIdeasContext } from "@/lib/ideas/adaptive-context";
import type { ZodType } from "zod";
import type {
  BrandProfile,
  CreativeBrief,
  GenerationQuality,
  Platform,
  campaignPlanSchema,
  carouselPlanSchema,
  contentIdeasSchema,
  creativeEvaluationSchema,
  platformCopySchema,
  reelPlanSchema,
} from "./domain";

export type ContentIdeas = import("zod").infer<typeof contentIdeasSchema>;
export type CampaignPlan = import("zod").infer<typeof campaignPlanSchema>;
export type CarouselPlan = import("zod").infer<typeof carouselPlanSchema>;
export type ReelPlan = import("zod").infer<typeof reelPlanSchema>;
export type PlatformCopy = import("zod").infer<typeof platformCopySchema>;
export type CreativeEvaluation = import("zod").infer<
  typeof creativeEvaluationSchema
>;

export type ProviderResult<T> = {
  data: T;
  provider: string;
  model: string;
  requestId?: string;
  usage?: { inputTokens?: number; outputTokens?: number; totalTokens?: number };
  promptHash?: string;
  promptTemplateVersion?: string;
  outputSchemaVersion?: string;
};

export interface CreativeIntelligenceProvider {
  generateBrandProfile(input: {
    sources: Array<{ id: string; title?: string; content: string }>;
    manualContext?: string;
  }): Promise<ProviderResult<BrandProfile>>;
  generateContentIdeas(input: {
    brandContext: string;
    recentContent?: string[];
    count?: number;
    adaptiveContext?: AdaptiveIdeasContext;
  }): Promise<ProviderResult<ContentIdeas>>;
  generateCampaignStrategy(input: {
    brandContext: string;
    brief: string;
    platforms: Platform[];
    size: number;
  }): Promise<ProviderResult<CampaignPlan>>;
  generateCreativeBrief(input: {
    brandContext: string;
    brief: string;
    creativeType?: string;
    platforms: Platform[];
    recipeKey?: string;
  }): Promise<ProviderResult<CreativeBrief>>;
  generateCarouselPlan(input: {
    brandContext: string;
    brief: CreativeBrief;
    slides?: number;
  }): Promise<ProviderResult<CarouselPlan>>;
  generateReelPlan(input: {
    brandContext: string;
    brief: CreativeBrief;
  }): Promise<ProviderResult<ReelPlan>>;
  generatePlatformCopy(input: {
    brandContext: string;
    brief: CreativeBrief;
    platforms: Platform[];
  }): Promise<ProviderResult<PlatformCopy>>;
  regenerateCopy(input: {
    brandContext: string;
    current: PlatformCopy;
    instruction: string;
  }): Promise<ProviderResult<PlatformCopy>>;
  evaluateCreative(input: {
    brandContext: string;
    brief: CreativeBrief;
    copy: PlatformCopy;
    deterministicIssues: string[];
  }): Promise<ProviderResult<CreativeEvaluation>>;
  summariseBrandLearning(input: {
    brandContext: string;
    events: unknown[];
  }): Promise<
    ProviderResult<{
      summary: string;
      candidates: Array<{ key: string; value: unknown; confidence: number }>;
    }>
  >;
}

export type GeneratedImage = {
  bytes: Uint8Array;
  mimeType: "image/png" | "image/jpeg" | "image/webp";
  width?: number;
  height?: number;
  revisedPrompt?: string;
};

export interface CreativeImageProvider {
  generateImage(input: {
    prompt: string;
    width: number;
    height: number;
    quality: GenerationQuality;
    idempotencyKey?: string;
  }): Promise<ProviderResult<GeneratedImage>>;
  editImage(input: {
    prompt: string;
    images: Array<{ bytes: Uint8Array; mimeType: string; filename: string }>;
    width: number;
    height: number;
    quality: GenerationQuality;
    idempotencyKey?: string;
  }): Promise<ProviderResult<GeneratedImage>>;
  createProductScene(
    input: Parameters<CreativeImageProvider["editImage"]>[0],
  ): Promise<ProviderResult<GeneratedImage>>;
  createBackground(
    input: Parameters<CreativeImageProvider["generateImage"]>[0],
  ): Promise<ProviderResult<GeneratedImage>>;
}

export type StructuredGenerator = <T>(input: {
  name: string;
  schema: ZodType<T>;
  prompt: string;
}) => Promise<ProviderResult<T>>;
