import "server-only";
import { getServerEnvironment } from "@/lib/config/env";
import { generateGpuMedia, gpuConfigured } from "@/lib/gpu/service";
import { gpuError } from "@/lib/gpu/modal-http";
import { GPU_MODELS } from "@/lib/gpu/registry";
import type {
  ImageGenerationAdapter,
  ImageGenerationModelKey,
  ImageGenerationProviderRequest,
  ImageGenerationProviderResult,
} from "../types";

/** Router adapter. Transport and durable execution are shared with the async API. */
export class ModalImageAdapter implements ImageGenerationAdapter {
  readonly provider = "modal" as const;
  isConfigured() {
    return gpuConfigured("qwen-image-modal");
  }
  supportsModel(key: ImageGenerationModelKey) {
    return key === "qwen-image-modal";
  }
  resolveProviderModelId() {
    return GPU_MODELS["qwen-image-modal"].model;
  }
  async generate(
    request: ImageGenerationProviderRequest,
  ): Promise<ImageGenerationProviderResult> {
    if (!this.supportsModel(request.modelKey))
      throw gpuError(
        "INVALID_REQUEST",
        "Modal Qwen Image is a distinct model from hosted Qwen Image 3.",
      );
    if (request.referenceImage || request.negativePrompt)
      throw gpuError(
        "INVALID_REQUEST",
        "The deployed Qwen endpoint supports text prompts only.",
      );
    if (!request.gpuContext)
      throw gpuError(
        "INVALID_REQUEST",
        "GPU generation requires workspace and brand ownership context.",
      );
    const result = await generateGpuMedia({
      ...request.gpuContext,
      modelKey: "qwen-image-modal",
      prompt: request.prompt,
      aspectRatio: request.aspectRatio,
      seed: request.seed,
      idempotencyKey: request.idempotencyKey,
      includeBrandContext: false,
    });
    return {
      provider: "modal",
      modelKey: request.modelKey,
      providerModelId: result.model,
      imageBuffer: result.bytes,
      mimeType: result.mimeType,
      width: result.width!,
      height: result.height!,
      latencyMs: result.latencyMs,
      actualCostUsd:
        (result.latencyMs / 1000) *
        getServerEnvironment().MODAL_ESTIMATED_GPU_COST_PER_SECOND,
      costIsFinal: false,
      metadata: { gpuAssetId: result.assetId },
    };
  }
}
