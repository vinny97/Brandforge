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

type RunPodVideoConfig = {
  apiKey?: string;
  baseUrl?: string;
  endpoints?: Partial<Record<VideoGenerationModelKey, string>>;
  verifyEndpointHealth?: boolean;
  timeoutMs?: number;
  fetchImpl?: FetchLike;
};

type RunPodVideoJobResponse = {
  id?: string;
  status?: string;
  error?: string;
  executionTime?: number;
  output?: {
    video_url?: string;
    result?: string;
    url?: string;
    cost?: number;
  };
};

type RunPodHealthResponse = {
  workers?: {
    ready?: number;
    idle?: number;
    running?: number;
  };
  supported_modes?: VideoMode[];
  supported_durations?: number[];
  supported_aspect_ratios?: VideoAspectRatio[];
};

const RUNPOD_VIDEO_MODELS = new Set<VideoGenerationModelKey>([
  "minimax-hailuo-02",
  "wan-2.2",
  "wan-2.5",
  "wan-2.6",
  "seedance-1.5-pro",
]);

/**
 * RunPod Model API video generation adapter for:
 * - MiniMax Hailuo 02
 * - Wan 2.2, Wan 2.5, Wan 2.6
 * - Seedance 1.5 Pro
 *
 * Checks endpoint capabilities & supported modes before enabling/submitting each model.
 */
export class RunPodVideoAdapter implements VideoGenerationAdapter {
  readonly provider = "runpod" as const;
  private readonly config: RunPodVideoConfig;

  constructor(config: RunPodVideoConfig = {}) {
    this.config = config;
  }

  private getApiKey() {
    return this.config.apiKey ?? getServerEnvironment().RUNPOD_API_KEY;
  }

  private getBaseUrl() {
    return (
      this.config.baseUrl ?? getServerEnvironment().RUNPOD_API_BASE_URL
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
    return RUNPOD_VIDEO_MODELS.has(modelKey);
  }

  resolveProviderModelId(modelKey: VideoGenerationModelKey): string {
    const override = this.config.endpoints?.[modelKey];
    if (override) return override;

    const env = getServerEnvironment();
    switch (modelKey) {
      case "minimax-hailuo-02":
        return env.RUNPOD_MINIMAX_HAILUO_02_ENDPOINT;
      case "wan-2.2":
        return env.RUNPOD_WAN_22_ENDPOINT;
      case "wan-2.5":
        return env.RUNPOD_WAN_25_ENDPOINT;
      case "wan-2.6":
        return env.RUNPOD_WAN_26_ENDPOINT;
      case "seedance-1.5-pro":
        return env.RUNPOD_SEEDANCE_15_PRO_ENDPOINT;
      default:
        throw new AiMediaProviderError({
          code: "UNSUPPORTED_CAPABILITY",
          provider: this.provider,
          message: `RunPod video adapter does not support model ${modelKey}.`,
          retryable: false,
          fallbackEligible: false,
        });
    }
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
        reason: `Model ${modelKey} is not a RunPod video model.`,
      };
    }

    const apiKey = this.getApiKey();
    if (!apiKey) {
      return {
        available: false,
        supportedModes: entry.supportedModes,
        supportedDurationsSeconds: entry.supportedDurationsSeconds,
        supportedAspectRatios: entry.supportedAspectRatios,
        reason: "RUNPOD_API_KEY is not configured.",
      };
    }

    if (this.config.verifyEndpointHealth) {
      try {
        const endpoint = this.resolveProviderModelId(modelKey);
        const { data } = await fetchJsonWithTimeout<RunPodHealthResponse>({
          provider: this.provider,
          url: `${this.getBaseUrl()}/${encodeURIComponent(endpoint)}/health`,
          timeoutMs: Math.min(10_000, this.getTimeoutMs()),
          fetchImpl: this.config.fetchImpl,
          init: {
            method: "GET",
            headers: { Authorization: `Bearer ${apiKey}` },
          },
        });
        return {
          available: true,
          supportedModes: data.supported_modes?.length
            ? data.supported_modes
            : entry.supportedModes,
          supportedDurationsSeconds: data.supported_durations?.length
            ? data.supported_durations
            : entry.supportedDurationsSeconds,
          supportedAspectRatios: data.supported_aspect_ratios?.length
            ? data.supported_aspect_ratios
            : entry.supportedAspectRatios,
        };
      } catch (error) {
        return {
          available: false,
          supportedModes: entry.supportedModes,
          supportedDurationsSeconds: entry.supportedDurationsSeconds,
          supportedAspectRatios: entry.supportedAspectRatios,
          reason:
            error instanceof Error
              ? error.message
              : `RunPod endpoint for ${modelKey} failed capability check.`,
        };
      }
    }

    return {
      available: entry.endpointCapabilitiesVerified,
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
        message: "RUNPOD_API_KEY is not configured.",
        retryable: false,
        fallbackEligible: false,
      });
    }

    if (request.mode === "image_to_video" && !request.sourceImageUrl && !request.sourceImageBase64) {
      throw new AiMediaProviderError({
        code: "INVALID_REQUEST",
        provider: this.provider,
        message: "Image-to-video requires a source image URL or image data.",
        retryable: false,
        fallbackEligible: false,
      });
    }

    const inputPayload: Record<string, unknown> = {
      prompt: request.prompt,
      mode: request.mode,
      aspect_ratio: request.aspectRatio,
      duration: request.durationSeconds,
    };
    if (request.mode === "image_to_video") {
      inputPayload.image =
        request.sourceImageUrl ??
        `data:${request.sourceImageMimeType ?? "image/png"};base64,${request.sourceImageBase64}`;
    }

    const url = `${this.getBaseUrl()}/${encodeURIComponent(request.providerModelId)}/run`;
    const { data, headers } = await fetchJsonWithTimeout<RunPodVideoJobResponse>({
      provider: this.provider,
      url,
      timeoutMs: this.getTimeoutMs(),
      fetchImpl: this.config.fetchImpl,
      init: {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ input: inputPayload }),
      },
    });

    if (!data.id) {
      throw new AiMediaProviderError({
        code: "FAILED",
        provider: this.provider,
        message: "RunPod video API did not return a job ID.",
        providerRequestId: headers.get("x-request-id") ?? undefined,
        retryable: false,
        fallbackEligible: false,
      });
    }

    return {
      provider: this.provider,
      modelKey: request.modelKey,
      providerModelId: request.providerModelId,
      providerJobId: data.id,
      providerRequestId: data.id,
      status: data.status === "COMPLETED" ? "SUCCEEDED" : "PROCESSING",
      progressPercent: data.status === "COMPLETED" ? 100 : 15,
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
        message: "RUNPOD_API_KEY is not configured.",
        retryable: false,
        fallbackEligible: false,
      });
    }

    const url = `${this.getBaseUrl()}/${encodeURIComponent(input.providerModelId)}/status/${encodeURIComponent(input.providerJobId)}`;
    const { data } = await fetchJsonWithTimeout<RunPodVideoJobResponse>({
      provider: this.provider,
      url,
      timeoutMs: this.getTimeoutMs(),
      fetchImpl: this.config.fetchImpl,
      init: {
        method: "GET",
        headers: {
          Authorization: `Bearer ${apiKey}`,
        },
      },
    });

    if (data.status === "IN_QUEUE") {
      return {
        providerJobId: input.providerJobId,
        status: "QUEUED",
        progressPercent: 15,
      };
    }

    if (data.status === "IN_PROGRESS") {
      return {
        providerJobId: input.providerJobId,
        status: "PROCESSING",
        progressPercent: 55,
      };
    }

    if (data.status === "FAILED" || data.status === "CANCELLED") {
      return {
        providerJobId: input.providerJobId,
        status: data.status === "CANCELLED" ? "CANCELLED" : "FAILED",
        progressPercent: 100,
        errorCode: `RUNPOD_${data.status}`,
        errorMessage: data.error || `RunPod video job ${data.status}.`,
      };
    }

    const videoUrl =
      data.output?.video_url ?? data.output?.result ?? data.output?.url;
    if (!videoUrl) {
      return {
        providerJobId: input.providerJobId,
        status: "FAILED",
        progressPercent: 100,
        errorCode: "RUNPOD_EMPTY_OUTPUT",
        errorMessage: "RunPod video job completed without a video URL.",
      };
    }

    const downloaded = await downloadMediaBuffer({
      provider: this.provider,
      url: videoUrl,
      timeoutMs: this.getTimeoutMs(),
      fetchImpl: this.config.fetchImpl,
    });

    return {
      providerJobId: input.providerJobId,
      status: "SUCCEEDED",
      progressPercent: 100,
      videoUrl,
      videoBuffer: downloaded.buffer,
      mimeType: downloaded.mimeType || "video/mp4",
      actualCostUsd:
        typeof data.output?.cost === "number" ? data.output.cost : undefined,
      costIsFinal: typeof data.output?.cost === "number",
      metadata: {
        executionTime: data.executionTime,
      },
    };
  }
}
