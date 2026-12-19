import type { CreditAction } from "@/lib/billing/credit-costs";

export const AI_MEDIA_PROVIDERS = [
  "qwen-cloud",
  "openrouter",
  "runpod",
  "modal",
  "ideogram",
  "google",
  "google-veo",
] as const;

export type AiMediaProviderId = (typeof AI_MEDIA_PROVIDERS)[number];

export const AI_MEDIA_GENERATION_TYPES = [
  "IMAGE_GENERATION",
  "IMAGE_EDIT",
  "VIDEO_I2V",
  "VIDEO_T2V",
] as const;

export type AiMediaGenerationType = (typeof AI_MEDIA_GENERATION_TYPES)[number];

export const AI_MEDIA_GENERATION_STATUSES = [
  "QUEUED",
  "PROCESSING",
  "SUCCEEDED",
  "FAILED",
  "CANCELLED",
] as const;

export type AiMediaGenerationStatus =
  (typeof AI_MEDIA_GENERATION_STATUSES)[number];

export const IMAGE_ASPECT_RATIOS = ["1:1", "4:5", "9:16", "16:9"] as const;
export type ImageAspectRatio = (typeof IMAGE_ASPECT_RATIOS)[number];

export const IMAGE_QUALITIES = ["standard", "high", "premium"] as const;
export type ImageQuality = (typeof IMAGE_QUALITIES)[number];

export const VIDEO_ASPECT_RATIOS = ["16:9", "9:16", "1:1"] as const;
export type VideoAspectRatio = (typeof VIDEO_ASPECT_RATIOS)[number];

export const IMAGE_GENERATION_MODEL_KEYS = [
  "qwen-image-modal",
  "riverflow-v2.5-fast",
  "flux-3-1-image",
  "recraft-v4.1-flash-v2",
  "seedream-5-0-flash",
  "qwen-image-3",
  "qwen-image-3-pro",
  "qwen-image-2.1-turbo",
  "seedream-4.0-t2i",
] as const;
export type ImageGenerationModelKey =
  (typeof IMAGE_GENERATION_MODEL_KEYS)[number];

export const IMAGE_EDIT_MODEL_KEYS = [
  "seedream-4.0-edit",
  "qwen-image-edit-2511",
  "ideogram-4.6-precise-edit",
  "nano-banana",
] as const;
export type ImageEditModelKey = (typeof IMAGE_EDIT_MODEL_KEYS)[number];

export const VIDEO_GENERATION_MODEL_KEYS = [
  "ltx-video-modal", "wan-i2v-modal", "wan-a14b-modal",
  "veo-3.1-lite",
  "veo-3.1-fast",
  "veo-3.1-standard",
  "minimax-hailuo-02",
  "wan-2.2",
  "wan-2.5",
  "wan-2.6",
  "seedance-1.5-pro",
] as const;
export type VideoGenerationModelKey =
  (typeof VIDEO_GENERATION_MODEL_KEYS)[number];

export type AiMediaModelKey =
  | ImageGenerationModelKey
  | ImageEditModelKey
  | VideoGenerationModelKey;

export type ImageDimensions = {
  width: number;
  height: number;
  aspectRatio: ImageAspectRatio;
  orientation: "square" | "portrait" | "landscape";
};

export type ImageGenerationProviderId =
  | "qwen-cloud"
  | "openrouter"
  | "runpod"
  | "modal";

export type VideoGenerationProviderId = "google-veo" | "runpod" | "modal";

export type ImageModelCatalogEntry = {
  key: ImageGenerationModelKey;
  label: string;
  purpose: string;
  defaultProvider: ImageGenerationProviderId;
  supportedProviders: ReadonlyArray<ImageGenerationProviderId>;
  supportedAspectRatios: ReadonlyArray<ImageAspectRatio>;
  supportedQualities: ReadonlyArray<ImageQuality>;
  creditAction: CreditAction;
  estimatedCostUsdByProvider: Partial<Record<AiMediaProviderId, number>>;
  gpu?: string;
  timeoutSeconds?: number;
  commercialUseApproved?: boolean;
  enabled?: boolean;
};

export type ImageEditTaskType =
  | "background_change"
  | "product_replace"
  | "object_removal"
  | "color_change"
  | "lighting_improvement"
  | "object_addition"
  | "style_transfer"
  | "text_logo_preserving"
  | "general";

export type ImageEditModelCatalogEntry = {
  key: ImageEditModelKey;
  label: string;
  purpose: string;
  provider: "runpod" | "ideogram" | "google";
  supportedTaskTypes: ReadonlyArray<ImageEditTaskType>;
  supportsQualitySelection: boolean;
  requiresCommercialLicenseApproval?: boolean;
  creditAction: CreditAction;
  estimatedCostUsd: number;
};

export type VideoMode = "image_to_video" | "text_to_video";

export type VideoModelCatalogEntry = {
  key: VideoGenerationModelKey;
  label: string;
  purpose: string;
  provider: VideoGenerationProviderId;
  supportedProviders?: ReadonlyArray<VideoGenerationProviderId>;
  supportedModes: ReadonlyArray<VideoMode>;
  supportedDurationsSeconds: ReadonlyArray<number>;
  defaultDurationSeconds: number;
  supportedAspectRatios: ReadonlyArray<VideoAspectRatio>;
  creditAction: CreditAction;
  estimatedCostUsdPerSecond: number;
  endpointCapabilitiesVerified: boolean;
  gpu?: string;
  timeoutSeconds?: number;
  commercialUseApproved?: boolean;
  enabled?: boolean;
};

export type GpuOwnershipContext = { workspaceId: string; brandId: string; userId?: string };

export type ImageGenerationProviderRequest = {
  gpuContext?: GpuOwnershipContext;
  seed?: number;
  modelKey: ImageGenerationModelKey;
  providerModelId: string;
  prompt: string;
  negativePrompt?: string;
  referenceImage?: {
    bytes: Uint8Array;
    mimeType: string;
  };
  aspectRatio: ImageAspectRatio;
  width: number;
  height: number;
  quality: ImageQuality;
  idempotencyKey: string;
};

export type ImageGenerationProviderResult = {
  provider: AiMediaProviderId;
  modelKey: ImageGenerationModelKey;
  providerModelId: string;
  imageBuffer: Buffer;
  mimeType: string;
  width: number;
  height: number;
  providerRequestId?: string;
  actualCostUsd: number;
  costIsFinal: boolean;
  latencyMs: number;
  metadata?: Record<string, unknown>;
};

export interface ImageGenerationAdapter {
  readonly provider: ImageGenerationProviderId;
  isConfigured(): boolean;
  supportsModel(modelKey: ImageGenerationModelKey): boolean;
  resolveProviderModelId(modelKey: ImageGenerationModelKey): string;
  generate(
    request: ImageGenerationProviderRequest,
  ): Promise<ImageGenerationProviderResult>;
}

export type ImageEditProviderRequest = {
  modelKey: ImageEditModelKey;
  providerModelId: string;
  instruction: string;
  taskType: ImageEditTaskType;
  preserveTextAndLogos: boolean;
  quality: ImageQuality;
  sourceImageBuffer: Buffer;
  sourceMimeType: string;
  sourceImageUrl?: string;
  width?: number;
  height?: number;
  idempotencyKey: string;
};

export type ImageEditProviderResult = {
  provider: "runpod" | "ideogram" | "google";
  modelKey: ImageEditModelKey;
  providerModelId: string;
  imageBuffer: Buffer;
  mimeType: string;
  width?: number;
  height?: number;
  providerRequestId?: string;
  actualCostUsd: number;
  costIsFinal: boolean;
  latencyMs: number;
  metadata?: Record<string, unknown>;
};

export interface ImageEditAdapter {
  readonly provider: "runpod" | "ideogram" | "google";
  isConfigured(): boolean;
  supportsModel(modelKey: ImageEditModelKey): boolean;
  resolveProviderModelId(modelKey: ImageEditModelKey): string;
  edit(request: ImageEditProviderRequest): Promise<ImageEditProviderResult>;
}

export type VideoGenerationProviderRequest = {
  gpuContext?: GpuOwnershipContext;
  sourceAssetId?: string;
  modelKey: VideoGenerationModelKey;
  providerModelId: string;
  mode: VideoMode;
  prompt: string;
  aspectRatio: VideoAspectRatio;
  durationSeconds: number;
  sourceImageUrl?: string;
  sourceImageBase64?: string;
  sourceImageMimeType?: string;
  idempotencyKey: string;
};

export type VideoGenerationSubmitResult = {
  provider: VideoGenerationProviderId;
  modelKey: VideoGenerationModelKey;
  providerModelId: string;
  providerJobId: string;
  providerRequestId?: string;
  status: "QUEUED" | "PROCESSING" | "SUCCEEDED";
  progressPercent: number;
  videoUrl?: string;
  videoBuffer?: Buffer;
  mimeType?: string;
  actualCostUsd?: number;
  costIsFinal?: boolean;
  metadata?: Record<string, unknown>;
};

export type VideoGenerationPollResult = {
  providerJobId: string;
  status: "QUEUED" | "PROCESSING" | "SUCCEEDED" | "FAILED" | "CANCELLED";
  progressPercent: number;
  videoUrl?: string;
  videoBuffer?: Buffer;
  mimeType?: string;
  actualCostUsd?: number;
  costIsFinal?: boolean;
  errorCode?: string;
  errorMessage?: string;
  metadata?: Record<string, unknown>;
};

export interface VideoGenerationAdapter {
  readonly provider: VideoGenerationProviderId;
  isConfigured(): boolean;
  supportsModel(modelKey: VideoGenerationModelKey): boolean;
  resolveProviderModelId(modelKey: VideoGenerationModelKey): string;
  checkEndpointCapabilities(modelKey: VideoGenerationModelKey): Promise<{
    available: boolean;
    supportedModes: ReadonlyArray<VideoMode>;
    supportedDurationsSeconds: ReadonlyArray<number>;
    supportedAspectRatios: ReadonlyArray<VideoAspectRatio>;
    reason?: string;
  }>;
  submit(
    request: VideoGenerationProviderRequest,
  ): Promise<VideoGenerationSubmitResult>;
  poll(input: {
    modelKey: VideoGenerationModelKey;
    providerModelId: string;
    providerJobId: string;
  }): Promise<VideoGenerationPollResult>;
}
