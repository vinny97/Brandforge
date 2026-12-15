import "server-only";

import { getServerEnvironment } from "@/lib/config/env";
import { AiMediaProviderError } from "../errors";
import {
  downloadMediaBuffer,
  fetchJsonWithTimeout,
  type FetchLike,
} from "../http";
import { IMAGE_EDIT_MODELS } from "../models";
import type {
  ImageEditAdapter,
  ImageEditModelKey,
  ImageEditProviderRequest,
  ImageEditProviderResult,
} from "../types";

type IdeogramEditConfig = {
  apiKey?: string;
  baseUrl?: string;
  modelId?: string;
  commercialLicenseApproved?: boolean;
  timeoutMs?: number;
  fetchImpl?: FetchLike;
};

type IdeogramEditResponse = {
  created?: string;
  data?: Array<{
    url?: string;
    resolution?: string;
    is_image_safe?: boolean;
  }>;
  usage?: {
    cost?: number;
  };
};

/**
 * Ideogram 4.6 Precise Edit via Ideogram's hosted API.
 * Never self-hosted. Strictly gated by IDEOGRAM_COMMERCIAL_LICENSE_APPROVED.
 */
export class IdeogramEditAdapter implements ImageEditAdapter {
  readonly provider = "ideogram" as const;
  private readonly config: IdeogramEditConfig;

  constructor(config: IdeogramEditConfig = {}) {
    this.config = config;
  }

  private getApiKey() {
    return this.config.apiKey ?? getServerEnvironment().IDEOGRAM_API_KEY;
  }

  private getBaseUrl() {
    return (
      this.config.baseUrl ?? getServerEnvironment().IDEOGRAM_BASE_URL
    ).replace(/\/+$/, "");
  }

  private getTimeoutMs() {
    return (
      this.config.timeoutMs ?? getServerEnvironment().AI_MEDIA_REQUEST_TIMEOUT_MS
    );
  }

  isLicenseApproved(): boolean {
    if (typeof this.config.commercialLicenseApproved === "boolean") {
      return this.config.commercialLicenseApproved;
    }
    return getServerEnvironment().IDEOGRAM_COMMERCIAL_LICENSE_APPROVED === "true";
  }

  isConfigured(): boolean {
    return Boolean(this.getApiKey()) && this.isLicenseApproved();
  }

  supportsModel(modelKey: ImageEditModelKey): boolean {
    return modelKey === "ideogram-4.6-precise-edit";
  }

  resolveProviderModelId(modelKey: ImageEditModelKey): string {
    if (modelKey === "ideogram-4.6-precise-edit") {
      return this.config.modelId ?? getServerEnvironment().IDEOGRAM_MODEL_ID;
    }
    throw new AiMediaProviderError({
      code: "UNSUPPORTED_CAPABILITY",
      provider: this.provider,
      message: `Ideogram adapter does not support model ${modelKey}.`,
      retryable: false,
      fallbackEligible: true,
    });
  }

  async edit(
    request: ImageEditProviderRequest,
  ): Promise<ImageEditProviderResult> {
    if (!this.isLicenseApproved()) {
      throw new AiMediaProviderError({
        code: "LICENSE_NOT_APPROVED",
        provider: this.provider,
        message:
          "Ideogram hosted API requires commercial licensing approval (set IDEOGRAM_COMMERCIAL_LICENSE_APPROVED=true).",
        retryable: false,
        fallbackEligible: true,
      });
    }

    const apiKey = this.getApiKey();
    if (!apiKey) {
      throw new AiMediaProviderError({
        code: "CONFIGURATION",
        provider: this.provider,
        message: "IDEOGRAM_API_KEY is not configured.",
        retryable: false,
        fallbackEligible: true,
      });
    }

    const startedAt = Date.now();
    const form = new FormData();
    form.append(
      "image_file",
      new Blob([new Uint8Array(request.sourceImageBuffer)], {
        type: request.sourceMimeType,
      }),
      "source.png",
    );
    form.append(
      "prompt",
      request.preserveTextAndLogos
        ? `${request.instruction}. Preserve existing text, logos, and branding accurately.`
        : request.instruction,
    );
    form.append("model", request.providerModelId);
    form.append(
      "rendering_speed",
      request.quality === "premium" ? "QUALITY" : "DEFAULT",
    );

    const { data, headers } =
      await fetchJsonWithTimeout<IdeogramEditResponse>({
        provider: this.provider,
        url: `${this.getBaseUrl()}/v1/ideogram-v3/edit`,
        timeoutMs: this.getTimeoutMs(),
        fetchImpl: this.config.fetchImpl,
        init: {
          method: "POST",
          headers: {
            "Api-Key": apiKey,
          },
          body: form,
        },
      });

    const imageUrl = data.data?.[0]?.url;
    if (!imageUrl) {
      throw new AiMediaProviderError({
        code: "FAILED",
        provider: this.provider,
        message: "Ideogram API response did not contain an edited image URL.",
        providerRequestId: headers.get("x-request-id") ?? undefined,
        retryable: false,
        fallbackEligible: true,
      });
    }

    const downloaded = await downloadMediaBuffer({
      provider: this.provider,
      url: imageUrl,
      timeoutMs: this.getTimeoutMs(),
      fetchImpl: this.config.fetchImpl,
    });

    const estimated = IMAGE_EDIT_MODELS[request.modelKey].estimatedCostUsd;
    const actualCostUsd =
      typeof data.usage?.cost === "number" ? data.usage.cost : estimated;

    return {
      provider: this.provider,
      modelKey: request.modelKey,
      providerModelId: request.providerModelId,
      imageBuffer: downloaded.buffer,
      mimeType: downloaded.mimeType || "image/png",
      width: request.width,
      height: request.height,
      providerRequestId: headers.get("x-request-id") ?? undefined,
      actualCostUsd,
      costIsFinal: typeof data.usage?.cost === "number",
      latencyMs: Date.now() - startedAt,
      metadata: {
        resolution: data.data?.[0]?.resolution,
        taskType: request.taskType,
      },
    };
  }
}
