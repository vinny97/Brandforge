export const businessResearchFailureCodes = [
  "BUSINESS_URL_INVALID",
  "BUSINESS_SITE_UNREACHABLE",
  "BUSINESS_SITE_BLOCKED",
  "BUSINESS_DOMAIN_MISMATCH",
  "BUSINESS_CONTENT_INSUFFICIENT",
  "BUSINESS_SCREENSHOT_FAILED",
  "BUSINESS_LOGO_NOT_FOUND",
  "BUSINESS_PROFILE_SYNTHESIS_FAILED",
  "FIRECRAWL_AUTH_FAILED",
  "FIRECRAWL_API_KEY_MISSING",
  "FIRECRAWL_RATE_LIMITED",
  "FIRECRAWL_QUOTA_EXCEEDED",
  "FIRECRAWL_TIMEOUT",
  "FIRECRAWL_UNAVAILABLE",
  "FIRECRAWL_INVALID_RESPONSE",
  "FIRECRAWL_PAGE_BUDGET_REQUIRED",
  "BUSINESS_SCAN_STATE_UNKNOWN",
] as const;

export type BusinessResearchFailureCode =
  (typeof businessResearchFailureCodes)[number];

export class BusinessResearchError extends Error {
  constructor(
    public readonly code: BusinessResearchFailureCode,
    message: string,
    public readonly retryable: boolean,
  ) {
    super(message);
    this.name = "BusinessResearchError";
  }
}
