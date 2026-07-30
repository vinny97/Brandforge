import "server-only";

import { toFile } from "openai";

import {
  getOpenAIClient,
  getOpenAIConfig,
} from "@/lib/brandforge/openai-provider";

import type {
  MaskedEditCapabilities,
  MaskedImageEditEstimate,
  MaskedImageEditEstimateRequest,
  MaskedImageEditProvider,
  MaskedImageEditRequest,
  MaskedImageEditResult,
} from "./contracts";
import { LocalizedImageEditError } from "./mask";

export const LOCALIZED_IMAGE_EDIT_MODEL = "localized-openai-gpt-image-1";

export class OpenAIMaskedImageEditProvider implements MaskedImageEditProvider {
  async getCapabilities(): Promise<MaskedEditCapabilities> {
    return {
      provider: "openai",
      supportsMask: true,
      maskFormat: "PNG_ALPHA",
      sourceFormats: ["image/png", "image/jpeg", "image/webp"],
      outputFormats: ["image/png", "image/jpeg"],
      maximumDimensions: { width: 1536, height: 1536 },
      preservesDimensions: false,
      supportsHighFidelity: true,
      supportsTransparentMask: true,
      providerModelAllowlist: [LOCALIZED_IMAGE_EDIT_MODEL],
      // API support alone is insufficient: an internal drift benchmark must
      // explicitly approve this candidate before customer traffic is enabled.
      approvedForCustomerUse: false,
    };
  }

  async estimate(
    request: MaskedImageEditEstimateRequest,
  ): Promise<MaskedImageEditEstimate> {
    if (request.modelAlias !== LOCALIZED_IMAGE_EDIT_MODEL)
      throw new LocalizedImageEditError(
        "LOCALIZED_EDIT_PROVIDER_UNAVAILABLE",
        "That localized editing model is not approved.",
      );
    return {
      credits: 2,
      currency: "CREDITS",
      requiresConfirmation: true,
      provider: "openai",
      modelAlias: request.modelAlias,
    };
  }

  async edit(request: MaskedImageEditRequest): Promise<MaskedImageEditResult> {
    const capabilities = await this.getCapabilities();
    if (!capabilities.approvedForCustomerUse)
      throw new LocalizedImageEditError(
        "LOCALIZED_EDIT_PROVIDER_UNAVAILABLE",
        "Localized image editing is being validated before customer rollout.",
      );
    const config = getOpenAIConfig();
    const [image, mask] = await Promise.all([
      toFile(Buffer.from(request.source), "source.png", {
        type: request.sourceMimeType,
      }),
      toFile(Buffer.from(request.mask), "mask.png", { type: "image/png" }),
    ]);
    const response = await getOpenAIClient(config).images.edit({
      model: "gpt-image-1",
      image,
      mask,
      prompt: request.instruction,
      size: request.height > request.width ? "1024x1536" : "1536x1024",
      quality: request.highFidelity ? "high" : "medium",
      output_format: "png",
      n: 1,
    });
    const encoded = response.data?.[0]?.b64_json;
    if (!encoded)
      throw new LocalizedImageEditError(
        "LOCALIZED_EDIT_OUTPUT_INVALID",
        "The edit provider returned no usable image.",
      );
    return {
      bytes: Buffer.from(encoded, "base64"),
      mimeType: "image/png",
      width: request.width,
      height: request.height,
      provider: "openai",
      model: "gpt-image-1",
      providerRequestId: response._request_id ?? undefined,
    };
  }
}

/** Deterministic benchmark-only provider. It lets the pipeline prove masking
 * and outside-mask preservation without pretending that an AI edit occurred. */
export class BenchmarkMaskedImageEditProvider implements MaskedImageEditProvider {
  async getCapabilities(): Promise<MaskedEditCapabilities> {
    return {
      provider: "benchmark-mock",
      supportsMask: true,
      maskFormat: "PNG_ALPHA",
      sourceFormats: ["image/png", "image/jpeg", "image/webp"],
      outputFormats: ["image/png"],
      maximumDimensions: { width: 4000, height: 4000 },
      preservesDimensions: true,
      supportsHighFidelity: false,
      supportsTransparentMask: true,
      providerModelAllowlist: ["benchmark-deterministic-v1"],
      approvedForCustomerUse: false,
    };
  }

  async estimate(): Promise<MaskedImageEditEstimate> {
    return {
      credits: 0,
      currency: "CREDITS",
      requiresConfirmation: false,
      provider: "benchmark-mock",
      modelAlias: "benchmark-deterministic-v1",
    };
  }

  async edit(request: MaskedImageEditRequest): Promise<MaskedImageEditResult> {
    return {
      bytes: request.source,
      mimeType: "image/png",
      width: request.width,
      height: request.height,
      provider: "benchmark-mock",
      model: "benchmark-deterministic-v1",
    };
  }
}

export function createMaskedImageEditProvider() {
  return new OpenAIMaskedImageEditProvider();
}
