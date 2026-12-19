import type { AiMediaProviderId } from "./types";

export type AiMediaErrorCode =
  | "CONFIGURATION"
  | "LICENSE_NOT_APPROVED"
  | "INVALID_REQUEST"
  | "UNSUPPORTED_CAPABILITY"
  | "AUTH_FAILED"
  | "RATE_LIMITED"
  | "TIMEOUT"
  | "PROVIDER_UNAVAILABLE"
  | "MODERATION_REJECTED"
  | "INSUFFICIENT_PROVIDER_CREDITS"
  | "FAILED";

export class AiMediaProviderError extends Error {
  readonly code: AiMediaErrorCode;
  readonly provider?: AiMediaProviderId;
  readonly status?: number;
  readonly retryable: boolean;
  readonly fallbackEligible: boolean;
  readonly providerRequestId?: string;
  readonly retryAfterMs?: number;

  constructor(input: {
    code: AiMediaErrorCode;
    message: string;
    provider?: AiMediaProviderId;
    status?: number;
    retryable?: boolean;
    fallbackEligible?: boolean;
    providerRequestId?: string;
    retryAfterMs?: number;
    cause?: unknown;
  }) {
    super(input.message, input.cause ? { cause: input.cause } : undefined);
    this.name = "AiMediaProviderError";
    this.code = input.code;
    this.provider = input.provider;
    this.status = input.status;
    this.retryable =
      input.retryable ??
      ["RATE_LIMITED", "TIMEOUT", "PROVIDER_UNAVAILABLE"].includes(input.code);
    this.fallbackEligible =
      input.fallbackEligible ??
      [
        "RATE_LIMITED",
        "TIMEOUT",
        "PROVIDER_UNAVAILABLE",
        "INSUFFICIENT_PROVIDER_CREDITS",
        "FAILED",
      ].includes(input.code);
    this.providerRequestId = input.providerRequestId;
    this.retryAfterMs = input.retryAfterMs;
  }
}

export function normalizeHttpError(input: {
  provider: AiMediaProviderId;
  status: number;
  message?: string;
  providerRequestId?: string;
  retryAfterHeader?: string | null;
}): AiMediaProviderError {
  const retryAfterSec = input.retryAfterHeader
    ? Number(input.retryAfterHeader)
    : Number.NaN;
  const retryAfterMs =
    Number.isFinite(retryAfterSec) && retryAfterSec >= 0
      ? Math.round(retryAfterSec * 1_000)
      : undefined;

  const baseMessage =
    input.message?.trim() || `${input.provider} returned HTTP ${input.status}.`;

  if (/moderation|safety|content[_ -]?policy|nsfw/i.test(baseMessage)) {
    return new AiMediaProviderError({
      code: "MODERATION_REJECTED",
      provider: input.provider,
      status: input.status,
      message: "The provider rejected the request under its content policy.",
      retryable: false,
      fallbackEligible: false,
      providerRequestId: input.providerRequestId,
    });
  }

  if (
    input.status === 402 ||
    /insufficient\s+(credit|balance|fund)|quota/i.test(baseMessage)
  ) {
    return new AiMediaProviderError({
      code: "INSUFFICIENT_PROVIDER_CREDITS",
      provider: input.provider,
      status: input.status,
      message: baseMessage,
      retryable: false,
      fallbackEligible: true,
      providerRequestId: input.providerRequestId,
    });
  }

  if (input.status === 401 || input.status === 403) {
    return new AiMediaProviderError({
      code: "AUTH_FAILED",
      provider: input.provider,
      status: input.status,
      message: `${input.provider} authentication failed.`,
      retryable: false,
      fallbackEligible: true,
      providerRequestId: input.providerRequestId,
    });
  }

  if (input.status === 429) {
    return new AiMediaProviderError({
      code: "RATE_LIMITED",
      provider: input.provider,
      status: input.status,
      message: `${input.provider} rate limited the request.`,
      retryable: true,
      fallbackEligible: true,
      providerRequestId: input.providerRequestId,
      retryAfterMs,
    });
  }

  if (input.status >= 500) {
    return new AiMediaProviderError({
      code: "PROVIDER_UNAVAILABLE",
      provider: input.provider,
      status: input.status,
      message: `${input.provider} is temporarily unavailable (HTTP ${input.status}).`,
      retryable: true,
      fallbackEligible: true,
      providerRequestId: input.providerRequestId,
    });
  }

  // A missing/misconfigured model on this provider is not a request defect —
  // another provider in the chain may well serve the same model key, so the
  // router must be allowed to fall through instead of killing the job.
  if (/model[^\n]*(not[ _-]?exist|not[ _-]?found|does not exist)|invalid[^\n]*model/i.test(baseMessage)) {
    return new AiMediaProviderError({
      code: "INVALID_REQUEST",
      provider: input.provider,
      status: input.status,
      message: `${input.provider} does not recognize the configured model: ${baseMessage}`,
      retryable: false,
      fallbackEligible: true,
      providerRequestId: input.providerRequestId,
    });
  }

  return new AiMediaProviderError({
    code: "INVALID_REQUEST",
    provider: input.provider,
    status: input.status,
    message: baseMessage,
    retryable: false,
    fallbackEligible: false,
    providerRequestId: input.providerRequestId,
  });
}
