import "server-only";
import {
  generateGpuMedia,
  gpuConfigured,
  processGpuJob,
} from "@/lib/gpu/service";
import { GPU_MODELS, isGpuModel } from "@/lib/gpu/registry";
import { gpuError } from "@/lib/gpu/modal-http";
import { VIDEO_GENERATION_MODELS } from "../models";
import type {
  VideoGenerationAdapter,
  VideoGenerationModelKey,
  VideoGenerationProviderRequest,
  VideoGenerationSubmitResult,
  VideoGenerationPollResult,
} from "../types";
export class ModalVideoAdapter implements VideoGenerationAdapter {
  readonly provider = "modal" as const;
  isConfigured() {
    return Object.keys(GPU_MODELS).some(
      (key) =>
        isGpuModel(key) &&
        GPU_MODELS[key].kind === "video" &&
        gpuConfigured(key),
    );
  }
  supportsModel(key: VideoGenerationModelKey) {
    return (
      isGpuModel(key) &&
      GPU_MODELS[key].kind === "video" &&
      GPU_MODELS[key].http
    );
  }
  resolveProviderModelId(key: VideoGenerationModelKey) {
    if (!isGpuModel(key))
      throw gpuError("INVALID_REQUEST", "Unknown GPU model.");
    return GPU_MODELS[key].model;
  }
  async checkEndpointCapabilities(key: VideoGenerationModelKey) {
    const model = VIDEO_GENERATION_MODELS[key];
    return {
      available:
        this.supportsModel(key) && isGpuModel(key) && gpuConfigured(key),
      supportedModes: model.supportedModes,
      supportedDurationsSeconds: model.supportedDurationsSeconds,
      supportedAspectRatios: model.supportedAspectRatios,
    };
  }
  async submit(
    request: VideoGenerationProviderRequest,
  ): Promise<VideoGenerationSubmitResult> {
    if (
      !this.supportsModel(request.modelKey) ||
      !isGpuModel(request.modelKey) ||
      !request.gpuContext ||
      !request.sourceAssetId ||
      request.mode !== "image_to_video"
    )
      throw gpuError(
        "INVALID_REQUEST",
        "Modal video requires a registered image-to-video model and an owned source asset.",
      );
    const result = await generateGpuMedia({
      ...request.gpuContext,
      modelKey: request.modelKey,
      sourceAssetId: request.sourceAssetId,
      prompt: request.prompt,
      aspectRatio: request.aspectRatio,
      durationSeconds: request.durationSeconds,
      idempotencyKey: request.idempotencyKey,
    });
    return {
      provider: "modal",
      modelKey: request.modelKey,
      providerModelId: result.model,
      providerJobId: result.assetId,
      status: "PROCESSING",
      progressPercent: 95,
      videoBuffer: result.bytes,
      mimeType: result.mimeType,
      costIsFinal: false,
      metadata: { gpuAssetId: result.assetId },
    };
  }
  async poll(input: {
    providerJobId: string;
  }): Promise<VideoGenerationPollResult> {
    const result = await processGpuJob(input.providerJobId);
    return {
      providerJobId: input.providerJobId,
      status: "PROCESSING",
      progressPercent: 95,
      videoBuffer: result.bytes,
      mimeType: result.mimeType,
      costIsFinal: false,
    };
  }
}
