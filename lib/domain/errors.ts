export class DomainError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status = 400,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class WorkspaceAccessError extends DomainError {
  constructor() {
    super(
      "WORKSPACE_ACCESS_DENIED",
      "You do not have access to this workspace.",
      403,
    );
  }
}
export class BrandNotReadyError extends DomainError {
  constructor() {
    super(
      "BRAND_NOT_READY",
      "Finish confirming this brand before creating work.",
    );
  }
}
export class WebsiteAnalysisError extends DomainError {
  constructor(
    message = "We could not analyse that website. You can retry or continue manually.",
  ) {
    super("WEBSITE_ANALYSIS_FAILED", message);
  }
}
export class GenerationLimitError extends DomainError {
  constructor() {
    super(
      "GENERATION_LIMIT_REACHED",
      "Your workspace has reached today’s generation limit.",
      429,
    );
  }
}
export class CreativePlanningError extends DomainError {
  /**
   * @param internalDetail Provider chain / Vertex failure detail for workers
   *   (stored on generation_jobs.internal_error_message). Customer-facing
   *   message stays generic.
   */
  constructor(public readonly internalDetail?: string) {
    super(
      "CREATIVE_PLANNING_FAILED",
      "We could not prepare the creative brief. Please try again.",
    );
  }
}
export class ImageGenerationError extends DomainError {
  constructor() {
    super(
      "IMAGE_GENERATION_FAILED",
      "We could not create the supporting visual. Please try again.",
    );
  }
}
export class CreativeRenderingError extends DomainError {
  constructor() {
    super(
      "CREATIVE_RENDERING_FAILED",
      "We could not apply your brand to the creative. Please try again.",
    );
  }
}
export class AssetUploadError extends DomainError {
  constructor() {
    super("ASSET_UPLOAD_FAILED", "The asset could not be stored safely.");
  }
}
export class ProviderConfigurationError extends DomainError {
  constructor(
    message = "The creative provider is not configured.",
  ) {
    super(
      "PROVIDER_NOT_CONFIGURED",
      message,
      503,
    );
  }
}
