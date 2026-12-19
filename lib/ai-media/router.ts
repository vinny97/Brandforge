import "server-only";

import { getServerEnvironment } from "@/lib/config/env";
import { AiMediaProviderError } from "./errors";
import { withRetries } from "./http";
import {
  IMAGE_EDIT_MODELS,
  IMAGE_GENERATION_MODELS,
  VIDEO_GENERATION_MODELS,
  resolveImageDimensions,
} from "./models";
import { GoogleNanoBananaEditAdapter } from "./providers/google-nano-banana";
import { GoogleVeoVideoAdapter } from "./providers/google-veo";
import { IdeogramEditAdapter } from "./providers/ideogram-edit";
import { ModalImageAdapter } from "./providers/modal-image";
import { ModalVideoAdapter } from "./providers/modal-video";
import { OpenRouterAiImageAdapter } from "./providers/openrouter-image";
import { QwenCloudImageAdapter } from "./providers/qwen-cloud";
import { RunPodImageEditAdapter } from "./providers/runpod-edit";
import { RunPodImageAdapter } from "./providers/runpod-image";
import { RunPodVideoAdapter } from "./providers/runpod-video";
import type {
  AiMediaProviderId,
  GpuOwnershipContext,
  ImageAspectRatio,
  ImageEditAdapter,
  ImageEditModelKey,
  ImageEditProviderRequest,
  ImageEditProviderResult,
  ImageGenerationAdapter,
  ImageGenerationModelKey,
  ImageGenerationProviderId,
  ImageGenerationProviderResult,
  ImageQuality,
  VideoAspectRatio,
  VideoGenerationAdapter,
  VideoGenerationModelKey,
  VideoGenerationPollResult,
  VideoGenerationProviderId,
  VideoGenerationSubmitResult,
  VideoMode,
} from "./types";

export type RoutedImageGenerationResult = ImageGenerationProviderResult & {
  requestedProvider: AiMediaProviderId;
  fallbackUsed: boolean;
  fallbackReason: string | null;
  retryCount: number;
};

export type RoutedImageEditResult = ImageEditProviderResult & {
  requestedProvider: AiMediaProviderId;
  fallbackUsed: boolean;
  fallbackReason: string | null;
  retryCount: number;
};

export type RoutedVideoSubmitResult = VideoGenerationSubmitResult & {
  requestedProvider: AiMediaProviderId;
  fallbackUsed: boolean;
  fallbackReason: string | null;
  retryCount: number;
};

export class CentralAiMediaRouter {
  private readonly imageAdapters: Map<
    ImageGenerationProviderId,
    ImageGenerationAdapter
  >;
  private readonly editAdapters: Map<
    "runpod" | "ideogram" | "google",
    ImageEditAdapter
  >;
  private readonly videoAdapters: Map<
    VideoGenerationProviderId,
    VideoGenerationAdapter
  >;
  private readonly maxRetries: number;
  private readonly sleep?: (ms: number) => Promise<void>;

  constructor(input?: {
    imageAdapters?: ImageGenerationAdapter[];
    editAdapters?: ImageEditAdapter[];
    videoAdapters?: VideoGenerationAdapter[];
    maxRetries?: number;
    sleep?: (ms: number) => Promise<void>;
  }) {
    const defaultImageAdapters: ImageGenerationAdapter[] = input?.imageAdapters ?? [
      new ModalImageAdapter(),
      new QwenCloudImageAdapter(),
      new OpenRouterAiImageAdapter(),
      new RunPodImageAdapter(),
    ];
    this.imageAdapters = new Map(
      defaultImageAdapters.map((adapter) => [adapter.provider, adapter]),
    );
    const defaultEditAdapters: ImageEditAdapter[] = input?.editAdapters ?? [
      new RunPodImageEditAdapter(),
      new IdeogramEditAdapter(),
      new GoogleNanoBananaEditAdapter(),
    ];
    this.editAdapters = new Map(
      defaultEditAdapters.map((adapter) => [adapter.provider, adapter]),
    );
    const defaultVideoAdapters: VideoGenerationAdapter[] =
      input?.videoAdapters ?? [
        new GoogleVeoVideoAdapter(),
        new RunPodVideoAdapter(),
        new ModalVideoAdapter(),
      ];
    this.videoAdapters = new Map(
      defaultVideoAdapters.map((adapter) => [adapter.provider, adapter]),
    );
    this.maxRetries =
      input?.maxRetries ?? getServerEnvironment().AI_MEDIA_MAX_RETRIES;
    this.sleep = input?.sleep;
  }

  registerEditAdapter(adapter: ImageEditAdapter) {
    this.editAdapters.set(adapter.provider, adapter);
  }

  registerVideoAdapter(adapter: VideoGenerationAdapter) {
    this.videoAdapters.set(adapter.provider, adapter);
  }

  resolveImageProviderChain(
    modelKey: ImageGenerationModelKey,
    preferredProvider?: ImageGenerationProviderId,
  ): Array<ImageGenerationProviderId> {
    const catalog = IMAGE_GENERATION_MODELS[modelKey];
    if (!catalog) {
      throw new AiMediaProviderError({
        code: "INVALID_REQUEST",
        message: `Model ${modelKey} is not in the approved image generation catalog.`,
        retryable: false,
        fallbackEligible: false,
      });
    }

    const ordered: Array<ImageGenerationProviderId> = [];
    if (preferredProvider) {
      if (!catalog.supportedProviders.includes(preferredProvider)) {
        throw new AiMediaProviderError({
          code: "UNSUPPORTED_CAPABILITY",
          provider: preferredProvider,
          message: `Provider ${preferredProvider} does not support model ${modelKey}.`,
          retryable: false,
          fallbackEligible: false,
        });
      }
      ordered.push(preferredProvider);
    } else {
      ordered.push(catalog.defaultProvider);
    }

    for (const candidate of catalog.supportedProviders) {
      if (!ordered.includes(candidate)) ordered.push(candidate);
    }

    return ordered;
  }

  async generateImage(input: {
    gpuContext?: GpuOwnershipContext;
    seed?: number;
    modelKey: ImageGenerationModelKey;
    preferredProvider?: ImageGenerationProviderId;
    prompt: string;
    negativePrompt?: string;
    referenceImage?: {
      bytes: Uint8Array;
      mimeType: string;
    };
    aspectRatio: ImageAspectRatio;
    quality?: ImageQuality;
    idempotencyKey: string;
  }): Promise<RoutedImageGenerationResult> {
    const catalog = IMAGE_GENERATION_MODELS[input.modelKey];
    const quality: ImageQuality =
      input.quality && catalog.supportedQualities.includes(input.quality)
        ? input.quality
        : catalog.supportedQualities[0]!;

    const dimensions = resolveImageDimensions(input.aspectRatio, quality);
    const chain = this.resolveImageProviderChain(
      input.modelKey,
      input.preferredProvider,
    );
    const requestedProvider = chain[0]!;

    let totalRetries = 0;
    let lastError: unknown;
    let fallbackReason: string | null = null;

    for (let index = 0; index < chain.length; index += 1) {
      const providerId = chain[index]!;
      const adapter = this.imageAdapters.get(providerId);
      if (!adapter || !adapter.isConfigured() || !adapter.supportsModel(input.modelKey)) {
        const reason = !adapter
          ? `Adapter for ${providerId} is not registered.`
          : !adapter.isConfigured()
            ? `Provider ${providerId} is not configured.`
            : `Provider ${providerId} does not support ${input.modelKey}.`;
        const skipError = new AiMediaProviderError({
          code: "CONFIGURATION",
          provider: providerId,
          message: reason,
          retryable: false,
          fallbackEligible: true,
        });
        // Never let a "provider skipped" error mask a real provider failure.
        if (!lastError) lastError = skipError;
        if (index < chain.length - 1) {
          fallbackReason = reason;
          continue;
        }
        throw lastError;
      }

      const providerModelId = adapter.resolveProviderModelId(input.modelKey);
      try {
        const { result, retryCount } = await withRetries({
          maxRetries: this.maxRetries,
          sleep: this.sleep,
          operation: () =>
            adapter.generate({
              gpuContext: input.gpuContext,
              seed: input.seed,
              modelKey: input.modelKey,
              providerModelId,
              prompt: input.prompt,
              negativePrompt: input.negativePrompt,
              referenceImage: input.referenceImage,
              aspectRatio: input.aspectRatio,
              width: dimensions.width,
              height: dimensions.height,
              quality,
              idempotencyKey:
                index === 0
                  ? input.idempotencyKey
                  : `${input.idempotencyKey}:fallback:${providerId}`,
            }),
        });
        totalRetries += retryCount;
        return {
          ...result,
          requestedProvider,
          fallbackUsed: index > 0,
          fallbackReason: index > 0 ? fallbackReason : null,
          retryCount: totalRetries,
        };
      } catch (error) {
        console.error("Image provider failed", { provider: providerId, model: input.modelKey, error: error instanceof Error ? error.message : String(error) });
        lastError = error;
        const canFallback =
          index < chain.length - 1 &&
          error instanceof AiMediaProviderError &&
          error.fallbackEligible;
        if (!canFallback) throw error;
        fallbackReason = error.message;
      }
    }

    throw lastError instanceof Error
      ? lastError
      : new AiMediaProviderError({
          code: "FAILED",
          message: "All configured image providers failed.",
          retryable: false,
          fallbackEligible: false,
        });
  }

  async editImage(input: {
    modelKey: ImageEditModelKey;
    fallbackModelKey?: ImageEditModelKey;
    request: Omit<ImageEditProviderRequest, "modelKey" | "providerModelId">;
  }): Promise<RoutedImageEditResult> {
    const modelChain: ImageEditModelKey[] = [input.modelKey];
    if (
      input.fallbackModelKey &&
      input.fallbackModelKey !== input.modelKey
    ) {
      modelChain.push(input.fallbackModelKey);
    }

    const requestedProvider = IMAGE_EDIT_MODELS[input.modelKey].provider;
    let totalRetries = 0;
    let lastError: unknown;
    let fallbackReason: string | null = null;

    for (let index = 0; index < modelChain.length; index += 1) {
      const modelKey = modelChain[index]!;
      const entry = IMAGE_EDIT_MODELS[modelKey];
      const adapter = this.editAdapters.get(entry.provider);
      if (!adapter || !adapter.isConfigured() || !adapter.supportsModel(modelKey)) {
        const reason = !adapter
          ? `Edit adapter for ${entry.provider} is not registered.`
          : `Provider ${entry.provider} is not configured or licensed for ${modelKey}.`;
        lastError = new AiMediaProviderError({
          code: "CONFIGURATION",
          provider: entry.provider,
          message: reason,
          retryable: false,
          fallbackEligible: true,
        });
        if (index < modelChain.length - 1) {
          fallbackReason = reason;
          continue;
        }
        throw lastError;
      }

      const providerModelId = adapter.resolveProviderModelId(modelKey);
      try {
        const { result, retryCount } = await withRetries({
          maxRetries: this.maxRetries,
          sleep: this.sleep,
          operation: () =>
            adapter.edit({
              ...input.request,
              modelKey,
              providerModelId,
              idempotencyKey:
                index === 0
                  ? input.request.idempotencyKey
                  : `${input.request.idempotencyKey}:fallback:${modelKey}`,
            }),
        });
        totalRetries += retryCount;
        return {
          ...result,
          requestedProvider,
          fallbackUsed: index > 0,
          fallbackReason: index > 0 ? fallbackReason : null,
          retryCount: totalRetries,
        };
      } catch (error) {
        lastError = error;
        const canFallback =
          index < modelChain.length - 1 &&
          error instanceof AiMediaProviderError &&
          error.fallbackEligible;
        if (!canFallback) throw error;
        fallbackReason = error.message;
      }
    }

    throw lastError instanceof Error
      ? lastError
      : new AiMediaProviderError({
          code: "FAILED",
          message: "Image editing failed across all attempted providers.",
          retryable: false,
          fallbackEligible: false,
        });
  }

  async submitVideo(input: {
    gpuContext?: GpuOwnershipContext;
    sourceAssetId?: string;
    modelKey: VideoGenerationModelKey;
    mode: VideoMode;
    prompt: string;
    aspectRatio: VideoAspectRatio;
    durationSeconds: number;
    sourceImageUrl?: string;
    sourceImageBase64?: string;
    sourceImageMimeType?: string;
    idempotencyKey: string;
  }): Promise<RoutedVideoSubmitResult> {
    const entry = VIDEO_GENERATION_MODELS[input.modelKey];
    if (!entry) {
      throw new AiMediaProviderError({
        code: "INVALID_REQUEST",
        message: `Model ${input.modelKey} is not in the approved video generation catalog.`,
        retryable: false,
        fallbackEligible: false,
      });
    }

    const adapter = this.videoAdapters.get(entry.provider);
    if (!adapter || !adapter.isConfigured()) {
      throw new AiMediaProviderError({
        code: "CONFIGURATION",
        provider: entry.provider,
        message: `Video provider ${entry.provider} is not configured.`,
        retryable: false,
        fallbackEligible: false,
      });
    }

    const capabilities = await adapter.checkEndpointCapabilities(input.modelKey);
    if (!capabilities.available) {
      throw new AiMediaProviderError({
        code: "UNSUPPORTED_CAPABILITY",
        provider: entry.provider,
        message:
          capabilities.reason ||
          `Video model ${input.modelKey} is not currently available on ${entry.provider}.`,
        retryable: false,
        fallbackEligible: false,
      });
    }
    if (!capabilities.supportedModes.includes(input.mode)) {
      throw new AiMediaProviderError({
        code: "UNSUPPORTED_CAPABILITY",
        provider: entry.provider,
        message: `Model ${input.modelKey} does not support ${input.mode}.`,
        retryable: false,
        fallbackEligible: false,
      });
    }

    const providerModelId = adapter.resolveProviderModelId(input.modelKey);
    const { result, retryCount } = await withRetries({
      maxRetries: this.maxRetries,
      sleep: this.sleep,
      operation: () =>
        adapter.submit({
          gpuContext: input.gpuContext,
          sourceAssetId: input.sourceAssetId,
          modelKey: input.modelKey,
          providerModelId,
          mode: input.mode,
          prompt: input.prompt,
          aspectRatio: input.aspectRatio,
          durationSeconds: input.durationSeconds,
          sourceImageUrl: input.sourceImageUrl,
          sourceImageBase64: input.sourceImageBase64,
          sourceImageMimeType: input.sourceImageMimeType,
          idempotencyKey: input.idempotencyKey,
        }),
    });

    return {
      ...result,
      requestedProvider: entry.provider,
      fallbackUsed: false,
      fallbackReason: null,
      retryCount,
    };
  }

  async pollVideo(input: {
    provider: "google-veo" | "runpod" | "modal";
    modelKey: VideoGenerationModelKey;
    providerModelId: string;
    providerJobId: string;
  }): Promise<VideoGenerationPollResult> {
    const adapter = this.videoAdapters.get(input.provider);
    if (!adapter) {
      throw new AiMediaProviderError({
        code: "CONFIGURATION",
        provider: input.provider,
        message: `Video adapter ${input.provider} is not registered.`,
        retryable: false,
        fallbackEligible: false,
      });
    }
    return adapter.poll({
      modelKey: input.modelKey,
      providerModelId: input.providerModelId,
      providerJobId: input.providerJobId,
    });
  }
}
