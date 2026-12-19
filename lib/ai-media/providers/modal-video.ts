import "server-only";

import { getServerEnvironment } from "@/lib/config/env";
import { AiMediaProviderError } from "../errors";
import { fetchJsonWithTimeout, type FetchLike } from "../http";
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

export type ModalVideoConfig = {
  enabled?: boolean;
  apiToken?: string;
  endpointUrl?: string;
  appName?: string;
  timeoutMs?: number;
  fetchImpl?: FetchLike;
};

type ModalVideoSubmitResponse = {
  job_id?: string;
  id?: string;
  status?: "QUEUED" | "PROCESSING" | "SUCCEEDED" | "FAILED" | "CANCELLED";
  progress_percent?: number;
  video_url?: string;
  mime_type?: string;
  cost_usd?: number;
  error?: string;
};

type ModalVideoStatusResponse = ModalVideoSubmitResponse & {
  detail?: string;
};

const MODAL_VIDEO_MODELS = new Set<VideoGenerationModelKey>(["wan-2.2"]);

export class ModalVideoAdapter implements VideoGenerationAdapter {
  readonly provider = "modal" as const;
  private readonly config: ModalVideoConfig;

  constructor(config: ModalVideoConfig = {}) {
    this.config = config;
  }

  private isEnabled(): boolean {
    if (typeof this.config.enabled === "boolean") return this.config.enabled;
    return getServerEnvironment().MODAL_ENABLED === "true";
  }

  private getApiToken(): string | undefined {
    return this.config.apiToken ?? getServerEnvironment().MODAL_API_TOKEN;
  }

  private getBaseEndpointUrl(): string | undefined {
    const raw =
      this.config.endpointUrl ?? getServerEnvironment().MODAL_VIDEO_ENDPOINT_URL;
    return raw?.replace(/\/+$/, "");
  }

  private getTimeoutMs(): number {
    return (
      this.config.timeoutMs ?? getServerEnvironment().AI_MEDIA_REQUEST_TIMEOUT_MS
    );
  }

  isConfigured(): boolean {
    return this.isEnabled() && Boolean(this.getBaseEndpointUrl());
  }

  supportsModel(modelKey: VideoGenerationModelKey): boolean {
    return MODAL_VIDEO_MODELS.has(modelKey);
  }

  resolveProviderModelId(modelKey: VideoGenerationModelKey): string {
    const appName = this.config.appName ?? getServerEnvironment().MODAL_VIDEO_APP;
    return `${appName}:${modelKey}`;
  }

  async checkEndpointCapabilities(modelKey: VideoGenerationModelKey): Promise<{
    available: boolean;
    supportedModes: ReadonlyArray<VideoMode>;
    supportedDurationsSeconds: ReadonlyArray<number>;
    supportedAspectRatios: ReadonlyArray<VideoAspectRatio>;
    reason?: string;
  }> {
    const catalog = VIDEO_GENERATION_MODELS[modelKey];
    if (!this.isConfigured() || !this.supportsModel(modelKey)) {
      return {
        available: false,
        supportedModes: catalog.supportedModes,
        supportedDurationsSeconds: catalog.supportedDurationsSeconds,
        supportedAspectRatios: catalog.supportedAspectRatios,
        reason: !this.isEnabled()
          ? "MODAL_ENABLED is false."
          : !this.getBaseEndpointUrl()
            ? "MODAL_VIDEO_ENDPOINT_URL is not configured."
            : `Model ${modelKey} is not enabled on Modal.`,
      };
    }

    return {
      available: true,
      supportedModes: catalog.supportedModes,
      supportedDurationsSeconds: catalog.supportedDurationsSeconds,
      supportedAspectRatios: catalog.supportedAspectRatios,
    };
  }

  private buildHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    const token = this.getApiToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    return headers;
  }

  async submit(
    request: VideoGenerationProviderRequest,
  ): Promise<VideoGenerationSubmitResult> {
    const baseUrl = this.getBaseEndpointUrl();
    if (!this.isEnabled() || !baseUrl) {
      throw new AiMediaProviderError({
        code: "CONFIGURATION",
        provider: this.provider,
        message: "Modal video adapter is not configured or MODAL_ENABLED is false.",
        retryable: false,
        fallbackEligible: true,
      });
    }

    const submitUrl = `${baseUrl}/submit`;
    const { data } = await fetchJsonWithTimeout<ModalVideoSubmitResponse>({
      provider: this.provider,
      url: submitUrl,
      timeoutMs: this.getTimeoutMs(),
      fetchImpl: this.config.fetchImpl,
      init: {
        method: "POST",
        headers: this.buildHeaders(),
        body: JSON.stringify({
          model: request.modelKey,
          mode: request.mode,
          prompt: request.prompt,
          aspect_ratio: request.aspectRatio,
          duration_seconds: request.durationSeconds,
          source_image_url: request.sourceImageUrl,
          source_image_base64: request.sourceImageBase64,
          source_image_mime_type: request.sourceImageMimeType,
          idempotency_key: request.idempotencyKey,
        }),
      },
    });

    const jobId = data.job_id ?? data.id;
    if (!jobId) {
      throw new AiMediaProviderError({
        code: "FAILED",
        provider: this.provider,
        message: "Modal video submit endpoint returned no job_id.",
        retryable: false,
        fallbackEligible: true,
      });
    }

    return {
      provider: this.provider,
      modelKey: request.modelKey,
      providerModelId: request.providerModelId,
      providerJobId: jobId,
      status: data.status === "SUCCEEDED" ? "SUCCEEDED" : data.status === "PROCESSING" ? "PROCESSING" : "QUEUED",
      progressPercent: data.progress_percent ?? 0,
      videoUrl: data.video_url,
      mimeType: data.mime_type ?? "video/mp4",
      actualCostUsd: data.cost_usd,
      costIsFinal: typeof data.cost_usd === "number",
    };
  }

  async poll(input: {
    modelKey: VideoGenerationModelKey;
    providerModelId: string;
    providerJobId: string;
  }): Promise<VideoGenerationPollResult> {
    const baseUrl = this.getBaseEndpointUrl();
    if (!this.isEnabled() || !baseUrl) {
      throw new AiMediaProviderError({
        code: "CONFIGURATION",
        provider: this.provider,
        message: "Modal video adapter is not configured.",
        retryable: false,
        fallbackEligible: false,
      });
    }

    const statusUrl = `${baseUrl}/status/${encodeURIComponent(input.providerJobId)}`;
    const { data } = await fetchJsonWithTimeout<ModalVideoStatusResponse>({
      provider: this.provider,
      url: statusUrl,
      timeoutMs: this.getTimeoutMs(),
      fetchImpl: this.config.fetchImpl,
      init: {
        method: "GET",
        headers: this.buildHeaders(),
      },
    });

    return {
      providerJobId: input.providerJobId,
      status: data.status ?? "PROCESSING",
      progressPercent: data.progress_percent ?? (data.status === "SUCCEEDED" ? 100 : 50),
      videoUrl: data.video_url,
      mimeType: data.mime_type ?? "video/mp4",
      actualCostUsd: data.cost_usd,
      costIsFinal: typeof data.cost_usd === "number",
      errorMessage: data.error ?? data.detail,
    };
  }
}
