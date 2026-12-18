import "server-only";

import { getServerEnvironment } from "@/lib/config/env";
import { AiMediaProviderError } from "../errors";
import {
  downloadMediaBuffer,
  fetchJsonWithTimeout,
  type FetchLike,
} from "../http";
import { VIDEO_GENERATION_MODELS } from "../models";
import type {
  VideoAspectRatio,
  VideoGenerationAdapter,
  VideoGenerationModelKey,
  VideoGenerationPollResult,
  VideoGenerationProviderRequest,
  VideoGenerationSubmitResult,
  VideoMode,
} from "../types";

type GoogleVeoConfig = {
  apiKey?: string;
  baseUrl?: string;
  liteModel?: string;
  fastModel?: string;
  standardModel?: string;
  timeoutMs?: number;
  fetchImpl?: FetchLike;
};

type VeoOperationResponse = {
  name?: string;
  done?: boolean;
  metadata?: {
    progressPercent?: number;
  };
  error?: {
    code?: number;
    message?: string;
  };
  response?: {
    generateVideoResponse?: {
      generatedSamples?: Array<{
        video?: {
          uri?: string;
          encoding?: string;
        };
      }>;
    };
  };
};

/**
 * Google Veo 3.1 API adapter (Lite, Fast, Standard).
 * Supports Image-to-Video (primary) and Text-to-Video via Gemini/Veo Developer API.
 */
export class GoogleVeoVideoAdapter implements VideoGenerationAdapter {
  readonly provider = "google-veo" as const;
  private readonly config: GoogleVeoConfig;

  constructor(config: GoogleVeoConfig = {}) {
    this.config = config;
  }

  private getApiKey() {
    if (this.config.apiKey) return this.config.apiKey;
    const env = getServerEnvironment();
    return env.GOOGLE_VEO_API_KEY ?? env.GOOGLE_API_KEY ?? env.GEMINI_API_KEY;
  }

  private getBaseUrl() {
    return (
      this.config.baseUrl ?? getServerEnvironment().GOOGLE_VEO_BASE_URL
    ).replace(/\/+$/, "");
  }

  private getTimeoutMs() {
    return (
      this.config.timeoutMs ?? getServerEnvironment().AI_MEDIA_REQUEST_TIMEOUT_MS
    );
  }

  isConfigured(): boolean {
    return Boolean(this.getApiKey());
  }

  supportsModel(modelKey: VideoGenerationModelKey): boolean {
    return (
      modelKey === "veo-3.1-lite" ||
      modelKey === "veo-3.1-fast" ||
      modelKey === "veo-3.1-standard"
    );
  }

  resolveProviderModelId(modelKey: VideoGenerationModelKey): string {
    if (modelKey === "veo-3.1-lite") {
      return (
        this.config.liteModel ?? getServerEnvironment().GOOGLE_VEO_31_LITE_MODEL
      );
    }
    if (modelKey === "veo-3.1-fast") {
      return (
        this.config.fastModel ?? getServerEnvironment().GOOGLE_VEO_31_FAST_MODEL
      );
    }
    if (modelKey === "veo-3.1-standard") {
      return (
        this.config.standardModel ??
        getServerEnvironment().GOOGLE_VEO_31_STANDARD_MODEL
      );
    }
    throw new AiMediaProviderError({
      code: "UNSUPPORTED_CAPABILITY",
      provider: this.provider,
      message: `Google Veo adapter does not support model ${modelKey}.`,
      retryable: false,
      fallbackEligible: false,
    });
  }

  async checkEndpointCapabilities(modelKey: VideoGenerationModelKey): Promise<{
    available: boolean;
    supportedModes: ReadonlyArray<VideoMode>;
    supportedDurationsSeconds: ReadonlyArray<number>;
    supportedAspectRatios: ReadonlyArray<VideoAspectRatio>;
    reason?: string;
  }> {
    const entry = VIDEO_GENERATION_MODELS[modelKey];
    if (!this.supportsModel(modelKey)) {
      return {
        available: false,
        supportedModes: [],
        supportedDurationsSeconds: [],
        supportedAspectRatios: [],
        reason: `Model ${modelKey} is not a Google Veo model.`,
      };
    }
    if (!this.isConfigured()) {
      return {
        available: false,
        supportedModes: entry.supportedModes,
        supportedDurationsSeconds: entry.supportedDurationsSeconds,
        supportedAspectRatios: entry.supportedAspectRatios,
        reason: "GOOGLE_VEO_API_KEY (or GOOGLE_API_KEY) is not configured.",
      };
    }
    return {
      available: true,
      supportedModes: entry.supportedModes,
      supportedDurationsSeconds: entry.supportedDurationsSeconds,
      supportedAspectRatios: entry.supportedAspectRatios,
    };
  }

  async submit(
    request: VideoGenerationProviderRequest,
  ): Promise<VideoGenerationSubmitResult> {
    const apiKey = this.getApiKey();
    if (!apiKey) {
      throw new AiMediaProviderError({
        code: "CONFIGURATION",
        provider: this.provider,
        message: "GOOGLE_VEO_API_KEY is not configured.",
        retryable: false,
        fallbackEligible: false,
      });
    }

    const instance: Record<string, unknown> = {
      prompt: request.prompt,
    };
    if (request.mode === "image_to_video") {
      if (!request.sourceImageBase64) {
        throw new AiMediaProviderError({
          code: "INVALID_REQUEST",
          provider: this.provider,
          message:
            "Image-to-video requires a source image for Google Veo.",
          retryable: false,
          fallbackEligible: false,
        });
      }
      instance.image = {
        bytesBase64Encoded: request.sourceImageBase64,
        mimeType: request.sourceImageMimeType ?? "image/png",
      };
    }

    const url = `${this.getBaseUrl()}/models/${encodeURIComponent(request.providerModelId)}:predictLongRunning`;
    const { data, headers } = await fetchJsonWithTimeout<VeoOperationResponse>({
      provider: this.provider,
      url,
      timeoutMs: this.getTimeoutMs(),
      fetchImpl: this.config.fetchImpl,
      init: {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          instances: [instance],
          parameters: {
            aspectRatio: request.aspectRatio,
            durationSeconds: request.durationSeconds,
            sampleCount: 1,
          },
        }),
      },
    });

    if (!data.name) {
      throw new AiMediaProviderError({
        code: "FAILED",
        provider: this.provider,
        message: "Google Veo did not return a long-running operation name.",
        providerRequestId: headers.get("x-request-id") ?? undefined,
        retryable: false,
        fallbackEligible: false,
      });
    }

    return {
      provider: this.provider,
      modelKey: request.modelKey,
      providerModelId: request.providerModelId,
      providerJobId: data.name,
      providerRequestId: headers.get("x-request-id") ?? undefined,
      status: data.done ? "SUCCEEDED" : "PROCESSING",
      progressPercent: data.done ? 100 : 15,
      metadata: {
        mode: request.mode,
        aspectRatio: request.aspectRatio,
        durationSeconds: request.durationSeconds,
      },
    };
  }

  async poll(input: {
    modelKey: VideoGenerationModelKey;
    providerModelId: string;
    providerJobId: string;
  }): Promise<VideoGenerationPollResult> {
    const apiKey = this.getApiKey();
    if (!apiKey) {
      throw new AiMediaProviderError({
        code: "CONFIGURATION",
        provider: this.provider,
        message: "GOOGLE_VEO_API_KEY is not configured.",
        retryable: false,
        fallbackEligible: false,
      });
    }

    const operationPath = input.providerJobId.replace(/^\/+/, "");
    const url = `${this.getBaseUrl()}/${operationPath}`;
    const { data } = await fetchJsonWithTimeout<VeoOperationResponse>({
      provider: this.provider,
      url,
      timeoutMs: this.getTimeoutMs(),
      fetchImpl: this.config.fetchImpl,
      init: {
        method: "GET",
        headers: {
          "x-goog-api-key": apiKey,
        },
      },
    });

    if (data.error) {
      return {
        providerJobId: input.providerJobId,
        status: "FAILED",
        progressPercent: 100,
        errorCode: String(data.error.code ?? "VEO_FAILED"),
        errorMessage: data.error.message ?? "Google Veo generation failed.",
      };
    }

    if (!data.done) {
      return {
        providerJobId: input.providerJobId,
        status: "PROCESSING",
        progressPercent: data.metadata?.progressPercent ?? 45,
      };
    }

    const videoUri =
      data.response?.generateVideoResponse?.generatedSamples?.[0]?.video?.uri;
    if (!videoUri) {
      return {
        providerJobId: input.providerJobId,
        status: "FAILED",
        progressPercent: 100,
        errorCode: "VEO_EMPTY_OUTPUT",
        errorMessage: "Google Veo completed without a video URI.",
      };
    }

    const downloaded = await downloadMediaBuffer({
      provider: this.provider,
      url: videoUri,
      headers: { "x-goog-api-key": apiKey },
      timeoutMs: this.getTimeoutMs(),
      fetchImpl: this.config.fetchImpl,
    });

    return {
      providerJobId: input.providerJobId,
      status: "SUCCEEDED",
      progressPercent: 100,
      videoUrl: videoUri,
      videoBuffer: downloaded.buffer,
      mimeType: downloaded.mimeType || "video/mp4",
      costIsFinal: false,
    };
  }
}
