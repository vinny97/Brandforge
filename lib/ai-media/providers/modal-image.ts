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

export type ModalImageConfig = {
  enabled?: boolean;
  apiToken?: string;
  endpointUrl?: string;
  appName?: string;
  timeoutMs?: number;
  fetchImpl?: FetchLike;
};

type ModalImageResponse = {
  id?: string;
  status?: string;
  error?: string;
  detail?: string;
  image_base64?: string;
  image_url?: string;
  images?: Array<string | { url?: string; base64?: string }>;
  mime_type?: string;
  width?: number;
  height?: number;
  execution_time_ms?: number;
  cost_usd?: number;
};

export class ModalImageAdapter implements ImageGenerationAdapter {
  readonly provider = "modal" as const;
  private readonly config: ModalImageConfig;

  constructor(config: ModalImageConfig = {}) {
    this.config = config;
  }

  private isEnabled(): boolean {
    if (typeof this.config.enabled === "boolean") return this.config.enabled;
    return getServerEnvironment().MODAL_ENABLED === "true";
  }

  private getApiToken(): string | undefined {
    return this.config.apiToken ?? getServerEnvironment().MODAL_API_TOKEN;
  }

  private getEndpointUrl(): string | undefined {
    return (
      this.config.endpointUrl ?? getServerEnvironment().MODAL_IMAGE_ENDPOINT_URL
    );
  }

  private getTimeoutMs(): number {
    return (
      this.config.timeoutMs ?? getServerEnvironment().AI_MEDIA_REQUEST_TIMEOUT_MS
    );
  }

  isConfigured(): boolean {
    return this.isEnabled() && Boolean(this.getEndpointUrl());
  }

  supportsModel(modelKey: ImageGenerationModelKey): boolean {
    return IMAGE_GENERATION_MODELS[modelKey]?.supportedProviders.includes("modal") ?? false;
  }

  resolveProviderModelId(modelKey: ImageGenerationModelKey): string {
    const appName = this.config.appName ?? getServerEnvironment().MODAL_IMAGE_APP;
    return `${appName}:${modelKey}`;
  }

  async generate(
    request: ImageGenerationProviderRequest,
  ): Promise<ImageGenerationProviderResult> {
    if (!this.isEnabled()) {
      throw new AiMediaProviderError({
        code: "CONFIGURATION",
        provider: this.provider,
        message: "MODAL_ENABLED is false.",
        retryable: false,
        fallbackEligible: true,
      });
    }

    const endpointUrl = this.getEndpointUrl();
    if (!endpointUrl) {
      throw new AiMediaProviderError({
        code: "CONFIGURATION",
        provider: this.provider,
        message: "MODAL_IMAGE_ENDPOINT_URL is not configured.",
        retryable: false,
        fallbackEligible: true,
      });
    }

    if (!this.supportsModel(request.modelKey)) {
      throw new AiMediaProviderError({
        code: "UNSUPPORTED_CAPABILITY",
        provider: this.provider,
        message: `Modal image adapter does not support model ${request.modelKey}.`,
        retryable: false,
        fallbackEligible: true,
      });
    }

    const startedAt = Date.now();
    const token = this.getApiToken();
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const { data } = await fetchJsonWithTimeout<ModalImageResponse>({
      provider: this.provider,
      url: endpointUrl,
      timeoutMs: this.getTimeoutMs(),
      fetchImpl: this.config.fetchImpl,
      init: {
        method: "POST",
        headers,
        body: JSON.stringify({
          model: request.modelKey,
          prompt: request.prompt,
          ...(request.negativePrompt
            ? { negative_prompt: request.negativePrompt }
            : {}),
          width: request.width,
          height: request.height,
          aspect_ratio: request.aspectRatio,
          quality: request.quality,
          idempotency_key: request.idempotencyKey,
        }),
      },
    });

    if (data.status === "FAILED" || data.error) {
      throw new AiMediaProviderError({
        code: "FAILED",
        provider: this.provider,
        message: data.error ?? data.detail ?? "Modal image generation failed.",
        retryable: false,
        fallbackEligible: true,
      });
    }

    const { imageBuffer, mimeType } = await this.extractImage(data);
    const catalog = IMAGE_GENERATION_MODELS[request.modelKey];
    const estimatedCost = catalog.estimatedCostUsdByProvider.modal ?? 0.015;

    return {
      provider: this.provider,
      modelKey: request.modelKey,
      providerModelId: request.providerModelId,
      imageBuffer,
      mimeType,
      width: data.width ?? request.width,
      height: data.height ?? request.height,
      providerRequestId: data.id,
      actualCostUsd:
        typeof data.cost_usd === "number" ? data.cost_usd : estimatedCost,
      costIsFinal: typeof data.cost_usd === "number",
      latencyMs:
        typeof data.execution_time_ms === "number"
          ? data.execution_time_ms
          : Date.now() - startedAt,
      metadata: {
        appName: this.config.appName ?? getServerEnvironment().MODAL_IMAGE_APP,
      },
    };
  }

  private async extractImage(
    data: ModalImageResponse,
  ): Promise<{ imageBuffer: Buffer; mimeType: string }> {
    const first = data.images?.[0];
    const base64Candidate =
      data.image_base64 ??
      (typeof first === "object" ? first?.base64 : undefined) ??
      (typeof first === "string" && first.startsWith("data:") ? first : undefined);

    if (base64Candidate) {
      if (base64Candidate.startsWith("data:")) {
        const decoded = decodeBase64DataUrl(base64Candidate);
        return {
          imageBuffer: decoded.buffer,
          mimeType: decoded.mimeType,
        };
      }
      return {
        imageBuffer: Buffer.from(base64Candidate, "base64"),
        mimeType: data.mime_type ?? "image/png",
      };
    }

    const urlCandidate =
      data.image_url ??
      (typeof first === "object" ? first?.url : undefined) ??
      (typeof first === "string" && !first.startsWith("data:") ? first : undefined);

    if (urlCandidate) {
      const downloaded = await downloadMediaBuffer({
        url: urlCandidate,
        provider: this.provider,
        timeoutMs: this.getTimeoutMs(),
        fetchImpl: this.config.fetchImpl,
      });
      return {
        imageBuffer: downloaded.buffer,
        mimeType: downloaded.mimeType,
      };
    }

    throw new AiMediaProviderError({
      code: "FAILED",
      provider: this.provider,
      message: "Modal image endpoint returned no image_base64 or image_url.",
      retryable: false,
      fallbackEligible: true,
    });
  }
}
