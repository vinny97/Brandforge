export type DomainErrorCode =
  | "authentication_required"
  | "workspace_access_denied"
  | "request_origin"
  | "brand_not_ready"
  | "unsafe_url"
  | "usage_limit"
  | "openai_configuration"
  | "creative_planning"
  | "image_generation"
  | "image_editing"
  | "static_rendering"
  | "video_rendering"
  | "creative_qa"
  | "publishing_connection"
  | "publishing"
  | "job_timeout"
  | "asset_validation";

export class BrandForgeError extends Error {
  constructor(
    public readonly code: DomainErrorCode,
    message: string,
    public readonly retryable = false,
    public readonly userMessage = "BrandForge could not complete that action.",
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = "BrandForgeError";
  }
}

export function safeDomainError(error: unknown) {
  if (error instanceof BrandForgeError) {
    return {
      code: error.code,
      message: error.userMessage,
      retryable: error.retryable,
    };
  }
  return {
    code: "internal_error",
    message: "Something went wrong. Please retry.",
    retryable: true,
  };
}
