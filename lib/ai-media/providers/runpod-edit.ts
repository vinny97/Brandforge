import "server-only";

import { getServerEnvironment } from "@/lib/config/env";
import { AiMediaProviderError } from "../errors";
import {
  decodeBase64DataUrl,
  downloadMediaBuffer,
  fetchJsonWithTimeout,
  type FetchLike,
} from "../http";
import { IMAGE_EDIT_MODELS } from "../models";
import { extractRunPodImageRef } from "./runpod-image";
import type {
  ImageEditAdapter,
  ImageEditModelKey,
  ImageEditProviderRequest,
  ImageEditProviderResult,
} from "../types";

type RunPodEditConfig = {
  apiKey?: string;
  baseUrl?: string;
  seedreamEditEndpoint?: string;
  qwenEdit2511Endpoint?: string;
  timeoutMs?: number;
  pollIntervalMs?: number;
  maxPollAttempts?: number;
  fetchImpl?: FetchLike;
};

type RunPodEditResponse = {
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

export class RunPodImageEditAdapter implements ImageEditAdapter {
  readonly provider = "runpod" as const;
  private readonly config: RunPodEditConfig;

  constructor(config: RunPodEditConfig = {}) {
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

  supportsModel(modelKey: ImageEditModelKey): boolean {
    return (
      modelKey === "seedream-4.0-edit" || modelKey === "qwen-image-edit-2511"
    );
  }

  resolveProviderModelId(modelKey: ImageEditModelKey): string {
    if (modelKey === "seedream-4.0-edit") {
      return (
        this.config.seedreamEditEndpoint ??
        getServerEnvironment().RUNPOD_SEEDREAM_4_EDIT_ENDPOINT
      );
    }
    if (modelKey === "qwen-image-edit-2511") {
      return (
        this.config.qwenEdit2511Endpoint ??
        getServerEnvironment().RUNPOD_QWEN_EDIT_2511_ENDPOINT
      );
    }
    throw new AiMediaProviderError({
      code: "UNSUPPORTED_CAPABILITY",
      provider: this.provider,
      message: `RunPod image edit adapter does not support model ${modelKey}.`,
      retryable: false,
      fallbackEligible: true,
    });
  }

  async edit(
    request: ImageEditProviderRequest,
  ): Promise<ImageEditProviderResult> {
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
        message: `RunPod image edit adapter does not support model ${request.modelKey}.`,
        retryable: false,
        fallbackEligible: true,
      });
    }

    const startedAt = Date.now();
    const imageInput =
      request.sourceImageUrl ??
      `data:${request.sourceMimeType};base64,${request.sourceImageBuffer.toString("base64")}`;

    const fullPrompt = request.preserveTextAndLogos
      ? `${request.instruction}. Strictly preserve all existing text, typography, and brand logos without distortion.`
      : request.instruction;

    const endpointUrl = `${this.getBaseUrl()}/${encodeURIComponent(request.providerModelId)}/runsync`;
    const { data: initial } = await fetchJsonWithTimeout<RunPodEditResponse>({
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
            prompt: fullPrompt,
            image: imageInput,
            images: [imageInput],
            task_type: request.taskType,
            quality: request.quality,
            output_format: "png",
          },
        }),
      },
    });

    const completed =
      initial.status === "IN_QUEUE" || initial.status === "IN_PROGRESS"
        ? await this.pollJob(request.providerModelId, initial.id!)
        : initial;

    if (completed.status === "FAILED" || completed.status === "CANCELLED") {
      throw new AiMediaProviderError({
        code: "FAILED",
        provider: this.provider,
        message:
          completed.error || `RunPod edit job ended with ${completed.status}.`,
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
        message: "RunPod edit response did not contain an output image.",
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

    const estimated = IMAGE_EDIT_MODELS[request.modelKey].estimatedCostUsd;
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
        taskType: request.taskType,
      },
    };
  }

  private async pollJob(
    endpoint: string,
    jobId: string,
  ): Promise<RunPodEditResponse> {
    const apiKey = this.getApiKey()!;
    const pollIntervalMs = this.config.pollIntervalMs ?? 1_500;
    const maxAttempts = this.config.maxPollAttempts ?? 40;

    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
      const { data } = await fetchJsonWithTimeout<RunPodEditResponse>({
        provider: this.provider,
        url: `${this.getBaseUrl()}/${encodeURIComponent(endpoint)}/status/${encodeURIComponent(jobId)}`,
        timeoutMs: this.getTimeoutMs(),
        fetchImpl: this.config.fetchImpl,
        init: {
          method: "GET",
          headers: { Authorization: `Bearer ${apiKey}` },
        },
      });
      if (data.status !== "IN_QUEUE" && data.status !== "IN_PROGRESS") {
        return data;
      }
    }

    throw new AiMediaProviderError({
      code: "TIMEOUT",
      provider: this.provider,
      message: `RunPod edit job ${jobId} timed out.`,
      providerRequestId: jobId,
      retryable: true,
      fallbackEligible: true,
    });
  }
}
