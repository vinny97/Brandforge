import "server-only";

import { getServerEnvironment } from "@/lib/config/env";
import { AiMediaProviderError } from "../errors";
import {
  decodeBase64DataUrl,
  downloadMediaBuffer,
  fetchJsonWithTimeout,
  type FetchLike,
} from "../http";
import { IMAGE_GENERATION_MODELS } from "../models";
import type {
  ImageGenerationAdapter,
  ImageGenerationModelKey,
  ImageGenerationProviderRequest,
  ImageGenerationProviderResult,
} from "../types";

type QwenCloudConfig = {
  apiKey?: string;
  baseUrl?: string;
  qwenImage3Model?: string;
  qwenImage3ProModel?: string;
  qwenImage3ProEnabled?: boolean;
  timeoutMs?: number;
  fetchImpl?: FetchLike;
};

type DashScopeImageResponse = {
  request_id?: string;
  output?: {
    task_id?: string;
    task_status?: string;
    results?: Array<{ url?: string; b64_image?: string }>;
    choices?: Array<{
      message?: {
        content?: Array<{ image?: string }>;
      };
    }>;
  };
  usage?: {
    image_count?: number;
    cost?: number;
  };
};

export class QwenCloudImageAdapter implements ImageGenerationAdapter {
  readonly provider = "qwen-cloud" as const;
  private readonly config: QwenCloudConfig;

  constructor(config: QwenCloudConfig = {}) {
    this.config = config;
  }

  private getApiKey() {
    return this.config.apiKey ?? getServerEnvironment().QWEN_CLOUD_API_KEY;
  }

  private getBaseUrl() {
    return (
      this.config.baseUrl ?? getServerEnvironment().QWEN_CLOUD_BASE_URL
    ).replace(/\/+$/, "");
  }

  private getTimeoutMs() {
    return (
      this.config.timeoutMs ?? getServerEnvironment().AI_MEDIA_REQUEST_TIMEOUT_MS
    );
  }

  private isProEnabled() {
    if (typeof this.config.qwenImage3ProEnabled === "boolean") {
      return this.config.qwenImage3ProEnabled;
    }
    return getServerEnvironment().QWEN_IMAGE_3_PRO_ENABLED === "true";
  }

  isConfigured(): boolean {
    return Boolean(this.getApiKey());
  }

  supportsModel(modelKey: ImageGenerationModelKey): boolean {
    if (modelKey === "qwen-image-3") return true;
    if (modelKey === "qwen-image-3-pro") return this.isProEnabled();
    return false;
  }

  resolveProviderModelId(modelKey: ImageGenerationModelKey): string {
    if (modelKey === "qwen-image-3") {
      return (
        this.config.qwenImage3Model ??
        getServerEnvironment().QWEN_IMAGE_3_MODEL
      );
    }
    if (modelKey === "qwen-image-3-pro") {
      return (
        this.config.qwenImage3ProModel ??
        getServerEnvironment().QWEN_IMAGE_3_PRO_MODEL
      );
    }
    throw new AiMediaProviderError({
      code: "UNSUPPORTED_CAPABILITY",
      provider: this.provider,
      message: `Qwen Cloud does not support model ${modelKey}.`,
      retryable: false,
      fallbackEligible: true,
    });
  }

  async generate(
    request: ImageGenerationProviderRequest,
  ): Promise<ImageGenerationProviderResult> {
    const apiKey = this.getApiKey();
    if (!apiKey) {
      throw new AiMediaProviderError({
        code: "CONFIGURATION",
        provider: this.provider,
        message: "QWEN_CLOUD_API_KEY is not configured.",
        retryable: false,
        fallbackEligible: true,
      });
    }
    if (!this.supportsModel(request.modelKey)) {
      throw new AiMediaProviderError({
        code: "UNSUPPORTED_CAPABILITY",
        provider: this.provider,
        message:
          request.modelKey === "qwen-image-3-pro"
            ? "Qwen Image 3 Pro API access is not enabled (set QWEN_IMAGE_3_PRO_ENABLED=true when available)."
            : `Qwen Cloud does not support model ${request.modelKey}.`,
        retryable: false,
        fallbackEligible: true,
      });
    }

    const startedAt = Date.now();
    const url = `${this.getBaseUrl()}/services/aigc/multimodal-generation/generation`;
    const size = `${request.width}*${request.height}`;

    const { data, headers } =
      await fetchJsonWithTimeout<DashScopeImageResponse>({
        provider: this.provider,
        url,
        timeoutMs: this.getTimeoutMs(),
        fetchImpl: this.config.fetchImpl,
        init: {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
            "X-Idempotency-Key": request.idempotencyKey,
          },
          body: JSON.stringify({
            model: request.providerModelId,
            input: {
              messages: [
                {
                  role: "user",
                  content: [{ text: request.prompt }],
                },
              ],
            },
            parameters: {
              size,
              n: 1,
              quality: request.quality,
              prompt_extend: true,
              watermark: false,
              ...(request.negativePrompt
                ? { negative_prompt: request.negativePrompt }
                : {}),
            },
          }),
        },
      });

    const imageRef =
      data.output?.choices?.[0]?.message?.content?.find((c) => c.image)?.image ??
      data.output?.results?.[0]?.url ??
      data.output?.results?.[0]?.b64_image;

    if (!imageRef) {
      throw new AiMediaProviderError({
        code: "FAILED",
        provider: this.provider,
        message: "Qwen Cloud response did not contain a generated image.",
        providerRequestId:
          data.request_id ?? headers.get("x-request-id") ?? undefined,
        retryable: false,
        fallbackEligible: true,
      });
    }

    const decoded = imageRef.startsWith("http")
      ? await downloadMediaBuffer({
          provider: this.provider,
          url: imageRef,
          timeoutMs: this.getTimeoutMs(),
          fetchImpl: this.config.fetchImpl,
        })
      : decodeBase64DataUrl(imageRef);

    const estimated =
      IMAGE_GENERATION_MODELS[request.modelKey].estimatedCostUsdByProvider[
        "qwen-cloud"
      ] ?? 0.025;
    const actualCostUsd =
      typeof data.usage?.cost === "number" && Number.isFinite(data.usage.cost)
        ? data.usage.cost
        : estimated;

    return {
      provider: this.provider,
      modelKey: request.modelKey,
      providerModelId: request.providerModelId,
      imageBuffer: decoded.buffer,
      mimeType: decoded.mimeType || "image/png",
      width: request.width,
      height: request.height,
      providerRequestId:
        data.request_id ?? headers.get("x-request-id") ?? undefined,
      actualCostUsd,
      costIsFinal: typeof data.usage?.cost === "number",
      latencyMs: Date.now() - startedAt,
      metadata: {
        size,
        quality: request.quality,
      },
    };
  }
}
