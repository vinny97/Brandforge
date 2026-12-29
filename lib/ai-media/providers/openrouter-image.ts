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

const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";

type OpenRouterImageAdapterConfig = {
  apiKey?: string;
  siteUrl?: string;
  appName?: string;
  qwenImage3Model?: string;
  qwenImage21TurboModel?: string;
  timeoutMs?: number;
  fetchImpl?: FetchLike;
};

type OpenRouterImagePayload = {
  id?: string;
  data?: Array<{ url?: string; b64_json?: string; media_type?: string }>;
  choices?: Array<{
    message?: {
      images?: Array<{
        image_url?: { url?: string };
        url?: string;
      }>;
      content?:
        | string
        | Array<{
            type?: string;
            image_url?: { url?: string };
            url?: string;
          }>;
    };
  }>;
  usage?: {
    cost?: number;
    total_cost?: number;
  };
};

export class OpenRouterAiImageAdapter implements ImageGenerationAdapter {
  readonly provider = "openrouter" as const;
  private readonly config: OpenRouterImageAdapterConfig;

  constructor(config: OpenRouterImageAdapterConfig = {}) {
    this.config = config;
  }

  private getApiKey() {
    return this.config.apiKey ?? getServerEnvironment().OPENROUTER_API_KEY;
  }

  private getTimeoutMs() {
    return (
      this.config.timeoutMs ?? getServerEnvironment().AI_MEDIA_REQUEST_TIMEOUT_MS
    );
  }

  isConfigured(): boolean {
    return Boolean(this.getApiKey());
  }

  supportsModel(modelKey: ImageGenerationModelKey): boolean {
    return (
      modelKey === "riverflow-v2.5-fast" ||
      modelKey === "flux-3-1-image" ||
      modelKey === "recraft-v4.1-flash-v2" ||
      modelKey === "seedream-5-0-flash" ||
      modelKey === "qwen-image-3" ||
      modelKey === "qwen-image-3-pro" ||
      modelKey === "qwen-image-2.1-turbo"
    );
  }

  resolveProviderModelId(modelKey: ImageGenerationModelKey): string {
    const env = getServerEnvironment();
    if (modelKey === "riverflow-v2.5-fast") {
      const configured = env.OPENROUTER_RIVERFLOW_V25_FAST_MODEL;
      return configured.startsWith("sourceful/riverflow")
        ? "google/gemini-3.1-flash-image"
        : configured;
    }
    if (modelKey === "flux-3-1-image") {
      return env.OPENROUTER_FLUX_31_MODEL;
    }
    if (modelKey === "recraft-v4.1-flash-v2") {
      return env.OPENROUTER_RECRAFT_V41_FLASH_MODEL;
    }
    if (modelKey === "seedream-5-0-flash") {
      return env.OPENROUTER_SEEDREAM_50_FLASH_MODEL;
    }
    if (modelKey === "qwen-image-3") {
      return this.config.qwenImage3Model ?? env.OPENROUTER_QWEN_IMAGE_3_MODEL;
    }
    if (modelKey === "qwen-image-3-pro") {
      return env.OPENROUTER_QWEN_IMAGE_3_PRO_MODEL;
    }
    if (modelKey === "qwen-image-2.1-turbo") {
      return (
        this.config.qwenImage21TurboModel ??
        env.OPENROUTER_QWEN_IMAGE_21_TURBO_MODEL
      );
    }
    throw new AiMediaProviderError({
      code: "UNSUPPORTED_CAPABILITY",
      provider: this.provider,
      message: `OpenRouter image adapter does not support model ${modelKey}.`,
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
        message: "OPENROUTER_API_KEY is not configured.",
        retryable: false,
        fallbackEligible: true,
      });
    }
    if (!this.supportsModel(request.modelKey)) {
      throw new AiMediaProviderError({
        code: "UNSUPPORTED_CAPABILITY",
        provider: this.provider,
        message: `OpenRouter image adapter does not support model ${request.modelKey}.`,
        retryable: false,
        fallbackEligible: true,
      });
    }

    const startedAt = Date.now();
    const appName =
      this.config.appName ?? getServerEnvironment().OPENROUTER_APP_NAME;
    const siteUrl =
      this.config.siteUrl ??
      getServerEnvironment().OPENROUTER_SITE_URL ??
      getServerEnvironment().APP_URL;
    const headers: Record<string, string> = {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "X-Title": appName,
    };
    if (siteUrl) headers["HTTP-Referer"] = siteUrl;

    const promptText = request.negativePrompt
      ? `${request.prompt}\n\nAvoid: ${request.negativePrompt}`
      : request.prompt;

    // OpenRouter unified Image Generation API (POST /api/v1/images).
    // Dedicated image models like qwen/qwen-image-3-pro reject /chat/completions.
    const body: Record<string, unknown> = {
      model: request.providerModelId,
      prompt: promptText,
      aspect_ratio: request.aspectRatio,
    };

    if (request.modelKey !== "recraft-v4.1-flash-v2") {
      body.resolution =
        request.width >= 1600 || request.height >= 1600 ? "2K" : "1K";
    }

    // black-forest-labs/flux-3-1-image strictly accepts "low" or "high" (400 for "standard").
    if (request.modelKey === "flux-3-1-image") {
      body.quality = request.quality === "high" ? "high" : "low";
    }

    if (request.referenceImage) {
      body.input_references = [
        {
          type: "image_url",
          image_url: {
            url: `data:${request.referenceImage.mimeType};base64,${Buffer.from(request.referenceImage.bytes).toString("base64")}`,
          },
        },
      ];
    }

    const { data, headers: responseHeaders } =
      await fetchJsonWithTimeout<OpenRouterImagePayload>({
        provider: this.provider,
        url: `${OPENROUTER_BASE_URL}/images`,
        timeoutMs: this.getTimeoutMs(),
        fetchImpl: this.config.fetchImpl,
        init: {
          method: "POST",
          headers,
          body: JSON.stringify(body),
        },
      });

    const imageRef = extractOpenRouterImageRef(data);
    const providerRequestId =
      data.id ??
      responseHeaders.get("x-generation-id") ??
      responseHeaders.get("x-request-id") ??
      undefined;
    if (!imageRef) {
      throw new AiMediaProviderError({
        code: "FAILED",
        provider: this.provider,
        message: "OpenRouter response did not include a generated image.",
        providerRequestId,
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

    const reportedCost =
      typeof data.usage?.cost === "number"
        ? data.usage.cost
        : typeof data.usage?.total_cost === "number"
          ? data.usage.total_cost
          : undefined;
    const estimated =
      IMAGE_GENERATION_MODELS[request.modelKey].estimatedCostUsdByProvider
        .openrouter ?? 0.025;

    return {
      provider: this.provider,
      modelKey: request.modelKey,
      providerModelId: request.providerModelId,
      imageBuffer: decoded.buffer,
      mimeType: data.data?.[0]?.media_type || decoded.mimeType || "image/png",
      width: request.width,
      height: request.height,
      providerRequestId,
      actualCostUsd: reportedCost ?? estimated,
      costIsFinal: typeof reportedCost === "number",
      latencyMs: Date.now() - startedAt,
      metadata: {
        aspectRatio: request.aspectRatio,
        quality: request.quality,
      },
    };
  }
}

function extractOpenRouterImageRef(
  payload: OpenRouterImagePayload,
): string | undefined {
  const fromData = payload.data?.[0]?.b64_json ?? payload.data?.[0]?.url;
  if (fromData) return fromData;

  const message = payload.choices?.[0]?.message;
  const fromImages =
    message?.images?.[0]?.image_url?.url ?? message?.images?.[0]?.url;
  if (fromImages) return fromImages;

  if (Array.isArray(message?.content)) {
    for (const part of message.content) {
      const candidate = part.image_url?.url ?? part.url;
      if (candidate) return candidate;
    }
  }
  return undefined;
}
