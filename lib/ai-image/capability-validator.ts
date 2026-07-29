import type {
  AiImageCapabilityDescriptor,
  AiImageGenerationRequest,
  AiImageModelCapabilities,
} from "./contracts";
import {
  AiImageValidationError,
  type AiImageValidationErrorCode,
} from "./errors";
import { requireRiverflowModel, type RiverflowModel } from "./riverflow-models";

export function capabilityAccepts(
  capability: AiImageCapabilityDescriptor | undefined,
  value: string | number | boolean,
) {
  if (!capability) return false;
  if (capability.type === "boolean") return typeof value === "boolean";
  if (capability.type === "enum")
    return capability.values.some((allowed) => allowed === value);
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= capability.min &&
    value <= capability.max
  );
}

function requireSupported(
  capability: AiImageCapabilityDescriptor | undefined,
  value: string | number | boolean,
  code: AiImageValidationErrorCode,
  message: string,
) {
  if (!capabilityAccepts(capability, value))
    throw new AiImageValidationError(code, message);
}

function validateProviderOptions(
  requested: AiImageGenerationRequest["providerOptions"],
  supported: AiImageModelCapabilities["providerOptions"],
) {
  if (!requested) return;
  for (const [providerSlug, options] of Object.entries(requested)) {
    const allowed = new Set(supported[providerSlug] ?? []);
    for (const optionName of Object.keys(options)) {
      if (!allowed.has(optionName))
        throw new AiImageValidationError(
          "AI_IMAGE_PROVIDER_OPTION_NOT_SUPPORTED",
          `Provider option ${providerSlug}.${optionName} is not supported by the selected endpoint.`,
        );
    }
  }
}

export function validateRiverflowImageRequest(
  request: AiImageGenerationRequest,
  capabilities: AiImageModelCapabilities,
): AiImageGenerationRequest & { model: RiverflowModel } {
  const model = requireRiverflowModel(request.model);
  if (
    capabilities.source !== "RUNTIME_ENDPOINT" ||
    capabilities.model !== model
  )
    throw new AiImageValidationError(
      "AI_IMAGE_CAPABILITIES_UNAVAILABLE",
      "Runtime endpoint capabilities do not match the requested model.",
    );

  if (request.size && request.resolution && request.size !== request.resolution)
    throw new AiImageValidationError(
      "AI_IMAGE_SIZE_CONFLICT",
      "Size and resolution cannot specify different output sizes.",
    );
  if (
    request.size &&
    /^\d+x\d+$/i.test(request.size) &&
    (request.resolution || request.aspectRatio)
  )
    throw new AiImageValidationError(
      "AI_IMAGE_SIZE_CONFLICT",
      "Explicit pixel dimensions cannot be combined with resolution or aspect ratio.",
    );

  if (request.resolution)
    requireSupported(
      capabilities.resolution,
      request.resolution,
      "AI_IMAGE_RESOLUTION_NOT_SUPPORTED",
      "The requested resolution is not supported by the selected endpoint.",
    );
  if (request.size)
    requireSupported(
      capabilities.size,
      request.size,
      "AI_IMAGE_RESOLUTION_NOT_SUPPORTED",
      "The requested size is not supported by the selected endpoint.",
    );
  if (request.aspectRatio)
    requireSupported(
      capabilities.aspectRatio,
      request.aspectRatio,
      "AI_IMAGE_ASPECT_RATIO_NOT_SUPPORTED",
      "The requested aspect ratio is not supported by the selected endpoint.",
    );

  requireSupported(
    capabilities.candidateCount,
    request.candidateCount,
    "AI_IMAGE_CANDIDATE_COUNT_NOT_SUPPORTED",
    "The requested candidate count is not supported by the selected endpoint.",
  );

  const referenceCount = request.referenceAssets?.length ?? 0;
  if (
    referenceCount > 0 &&
    !capabilityAccepts(capabilities.referenceCount, referenceCount)
  )
    throw new AiImageValidationError(
      "AI_IMAGE_REFERENCE_LIMIT_EXCEEDED",
      "The selected endpoint does not support this many reference images.",
    );

  if (request.outputFormat)
    requireSupported(
      capabilities.outputFormat,
      request.outputFormat,
      "AI_IMAGE_OUTPUT_FORMAT_NOT_SUPPORTED",
      "The requested output format is not supported by the selected endpoint.",
    );
  if (request.background)
    requireSupported(
      capabilities.background,
      request.background,
      "AI_IMAGE_BACKGROUND_NOT_SUPPORTED",
      "The requested background option is not supported by the selected endpoint.",
    );
  if (request.quality)
    requireSupported(
      capabilities.quality,
      request.quality,
      "AI_IMAGE_OPTION_NOT_SUPPORTED",
      "The requested quality option is not supported by the selected endpoint.",
    );
  if (request.stream !== undefined)
    requireSupported(
      capabilities.streaming,
      request.stream,
      "AI_IMAGE_OPTION_NOT_SUPPORTED",
      "Streaming is not supported by the selected endpoint.",
    );

  validateProviderOptions(
    request.providerOptions,
    capabilities.providerOptions,
  );
  return { ...request, model };
}
