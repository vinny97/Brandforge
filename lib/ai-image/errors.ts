export const AI_IMAGE_VALIDATION_ERROR_CODES = [
  "AI_IMAGE_MODEL_NOT_ALLOWED",
  "AI_IMAGE_RESOLUTION_NOT_SUPPORTED",
  "AI_IMAGE_ASPECT_RATIO_NOT_SUPPORTED",
  "AI_IMAGE_SIZE_CONFLICT",
  "AI_IMAGE_CANDIDATE_COUNT_NOT_SUPPORTED",
  "AI_IMAGE_REFERENCE_LIMIT_EXCEEDED",
  "AI_IMAGE_OUTPUT_FORMAT_NOT_SUPPORTED",
  "AI_IMAGE_BACKGROUND_NOT_SUPPORTED",
  "AI_IMAGE_PROVIDER_OPTION_NOT_SUPPORTED",
  "AI_IMAGE_OPTION_NOT_SUPPORTED",
  "AI_IMAGE_CAPABILITIES_UNAVAILABLE",
] as const;

export type AiImageValidationErrorCode =
  (typeof AI_IMAGE_VALIDATION_ERROR_CODES)[number];

export class AiImageValidationError extends Error {
  constructor(
    public readonly code: AiImageValidationErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "AiImageValidationError";
  }
}

export const RIVERFLOW_PROVIDER_ERROR_CODES = [
  "OPENROUTER_API_KEY_MISSING",
  "OPENROUTER_AUTH_FAILED",
  "OPENROUTER_RATE_LIMITED",
  "OPENROUTER_TIMEOUT",
  "OPENROUTER_PROVIDER_UNAVAILABLE",
  "OPENROUTER_BAD_REQUEST",
  "OPENROUTER_RESULT_STATE_UNKNOWN",
  "RIVERFLOW_FEATURE_DISABLED",
  "RIVERFLOW_ADMIN_TESTING_DISABLED",
  "RIVERFLOW_MODEL_NOT_ALLOWED",
  "RIVERFLOW_OPTION_NOT_SUPPORTED",
  "REFERENCE_ASSET_NOT_FOUND",
  "REFERENCE_ASSET_NOT_APPROVED",
  "REFERENCE_ASSET_NOT_READY",
  "REFERENCE_ASSET_DO_NOT_USE",
  "REFERENCE_ASSET_CROSS_TENANT",
  "REFERENCE_ASSET_STATE_CHANGED",
  "REFERENCE_LIMIT_EXCEEDED",
  "REQUEST_SIZE_EXCEEDED",
  "OUTPUT_MISSING",
  "OUTPUT_DECODE_FAILED",
  "OUTPUT_INVALID_MIME",
  "OUTPUT_INVALID_DIMENSIONS",
  "OUTPUT_TOO_LARGE",
  "OUTPUT_STORAGE_FAILED",
  "DATABASE_PERSISTENCE_FAILED",
  "RIVERFLOW_GENERATION_CANCELLED",
  "MODERATION_REJECTED",
  "PROVIDER_COST_UNAVAILABLE",
] as const;

export type RiverflowProviderErrorCode =
  (typeof RIVERFLOW_PROVIDER_ERROR_CODES)[number];

export class RiverflowProviderError extends Error {
  constructor(
    public readonly code: RiverflowProviderErrorCode,
    message: string,
    public readonly details: {
      status?: number;
      retryable: boolean;
      retryAfterMs?: number;
      providerRequestId?: string;
    } = { retryable: false },
  ) {
    super(message);
    this.name = "RiverflowProviderError";
  }
}

export function riverflowError(
  code: RiverflowProviderErrorCode,
  message: string,
  details: RiverflowProviderError["details"] = { retryable: false },
) {
  return new RiverflowProviderError(code, message, details);
}
