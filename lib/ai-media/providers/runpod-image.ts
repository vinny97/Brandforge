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

type RunPodImageConfig = {
  apiKey?: string;
  baseUrl?: string;
  seedreamT2iEndpoint?: string;
  timeoutMs?: number;
  pollIntervalMs?: number;
  maxPollAttempts?: number;
  fetchImpl?: FetchLike;
};

type RunPodResponse = {
  id?: string;
  status?: string;
  error?: string;
  executionTime?: number;
  output?: {
    image_url?: string;
    result?: string;
    images?: Array<string | { url?: string; base64?: string }>;
    cost?: number;
  };
};

export class RunPodImageAdapter implements ImageGenerationAdapter {
  readonly provider = "runpod" as const;
  private readonly config: RunPodImageConfig;

  constructor(config: RunPodImageConfig = {}) {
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

  supportsModel(modelKey: ImageGenerationModelKey): boolean {
    return modelKey === "seedream-4.0-t2i";
  }

  resolveProviderModelId(modelKey: ImageGenerationModelKey): string {
    if (modelKey === "seedream-4.0-t2i") {
      return (
        this.config.seedreamT2iEndpoint ??
        getServerEnvironment().RUNPOD_SEEDREAM_4_T2I_ENDPOINT
      );
    }
    throw new AiMediaProviderError({
      code: "UNSUPPORTED_CAPABILITY",
      provider: this.provider,
      message: `RunPod image generation adapter does not support model ${modelKey}.`,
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
        message: "RUNPOD_API_KEY is not configured.",
        retryable: false,
        fallbackEligible: true,
      });
    }
    if (!this.supportsModel(request.modelKey)) {
      throw new AiMediaProviderError({
        code: "UNSUPPORTED_CAPABILITY",
        provider: this.provider,
        message: `RunPod image generation adapter does not support model ${request.modelKey}.`,
        retryable: false,
        fallbackEligible: true,
      });
    }

    const startedAt = Date.now();
    const endpointUrl = `${this.getBaseUrl()}/${encodeURIComponent(request.providerModelId)}/runsync`;
    const { data: initial } = await fetchJsonWithTimeout<RunPodResponse>({
      provider: this.provider,
      url: endpointUrl,
      timeoutMs: this.getTimeoutMs(),
      fetchImpl: this.config.fetchImpl,
      init: {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          input: {
            prompt: request.prompt,
            ...(request.negativePrompt
              ? { negative_prompt: request.negativePrompt }
              : {}),
            size: `${request.width}*${request.height}`,
            width: request.width,
            height: request.height,
            aspect_ratio: request.aspectRatio,
            quality: request.quality,
            output_format: "png",
          },
        }),
      },
    });

    const completed =
      initial.status === "IN_QUEUE" || initial.status === "IN_PROGRESS"
        ? await this.pollRunPodJob(request.providerModelId, initial.id!)
        : initial;

    if (completed.status === "FAILED" || completed.status === "CANCELLED") {
      throw new AiMediaProviderError({
        code: "FAILED",
        provider: this.provider,
        message:
          completed.error || `RunPod Seedream job ended with ${completed.status}.`,
        providerRequestId: completed.id,
        retryable: false,
        fallbackEligible: true,
      });
    }

    const imageRef = extractRunPodImageRef(completed);
    if (!imageRef) {
      throw new AiMediaProviderError({
        code: "FAILED",
        provider: this.provider,
        message: "RunPod Seedream response did not contain an output image.",
        providerRequestId: completed.id,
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
      IMAGE_GENERATION_MODELS[request.modelKey].estimatedCostUsdByProvider
        .runpod ?? 0.028;
    const actualCostUsd =
      typeof completed.output?.cost === "number"
        ? completed.output.cost
        : estimated;

    return {
      provider: this.provider,
      modelKey: request.modelKey,
      providerModelId: request.providerModelId,
      imageBuffer: decoded.buffer,
      mimeType: decoded.mimeType || "image/png",
      width: request.width,
      height: request.height,
      providerRequestId: completed.id,
      actualCostUsd,
      costIsFinal: typeof completed.output?.cost === "number",
      latencyMs: Date.now() - startedAt,
      metadata: {
        executionTime: completed.executionTime,
        aspectRatio: request.aspectRatio,
      },
    };
  }

  private async pollRunPodJob(
    endpoint: string,
    jobId: string,
  ): Promise<RunPodResponse> {
    const apiKey = this.getApiKey()!;
    const pollIntervalMs = this.config.pollIntervalMs ?? 1_500;
    const maxAttempts = this.config.maxPollAttempts ?? 40;

    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
      const { data } = await fetchJsonWithTimeout<RunPodResponse>({
        provider: this.provider,
        url: `${this.getBaseUrl()}/${encodeURIComponent(endpoint)}/status/${encodeURIComponent(jobId)}`,
        timeoutMs: this.getTimeoutMs(),
        fetchImpl: this.config.fetchImpl,
        init: {
          method: "GET",
          headers: {
            Authorization: `Bearer ${apiKey}`,
          },
        },
      });
      if (data.status !== "IN_QUEUE" && data.status !== "IN_PROGRESS") {
        return data;
      }
    }

    throw new AiMediaProviderError({
      code: "TIMEOUT",
      provider: this.provider,
      message: `RunPod job ${jobId} timed out while polling.`,
      providerRequestId: jobId,
      retryable: true,
      fallbackEligible: true,
    });
  }
}

export function extractRunPodImageRef(
  payload: RunPodResponse,
): string | undefined {
  const out = payload.output;
  if (!out) return undefined;
  if (typeof out.image_url === "string" && out.image_url) return out.image_url;
  if (typeof out.result === "string" && out.result) return out.result;
  const first = out.images?.[0];
  if (typeof first === "string" && first) return first;
  if (first && typeof first === "object") {
    return first.url ?? first.base64;
  }
  return undefined;
}
