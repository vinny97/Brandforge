import "server-only";

import { RiverflowProviderError, riverflowError } from "../errors";
import type { OpenRouterImageEndpointCapabilities } from "../openrouter-capabilities";
import { requireRiverflowModel } from "../riverflow-models";

const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";

export type OpenRouterFetch = (
  input: string | URL | Request,
  init?: RequestInit,
) => Promise<Response>;

export type SafeProviderLogger = {
  info?(message: string, metadata: Record<string, unknown>): void;
  warn?(message: string, metadata: Record<string, unknown>): void;
};

export type OpenRouterImageClientConfig = {
  apiKey?: string;
  siteUrl?: string;
  appName?: string;
  timeoutMs?: number;
  fetchImpl?: OpenRouterFetch;
  logger?: SafeProviderLogger;
};

export type OpenRouterImageResponse = {
  payload: unknown;
  providerRequestId?: string;
};

function retryAfterMs(value: string | null, now = Date.now()) {
  if (!value) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0)
    return Math.round(seconds * 1_000);
  const date = Date.parse(value);
  return Number.isFinite(date) ? Math.max(0, date - now) : undefined;
}

function safeUpstreamError(payload: unknown) {
  if (!payload || typeof payload !== "object") return {};
  const root = payload as Record<string, unknown>;
  const nested =
    root.error && typeof root.error === "object"
      ? (root.error as Record<string, unknown>)
      : root;
  return {
    code: typeof nested.code === "string" ? nested.code : undefined,
    message: typeof nested.message === "string" ? nested.message : undefined,
  };
}

function isModerationError(payload: unknown) {
  const upstream = safeUpstreamError(payload);
  return /moderation|content[_ -]?policy|safety/i.test(
    `${upstream.code ?? ""} ${upstream.message ?? ""}`,
  );
}

function isInsufficientCreditError(payload: unknown) {
  const upstream = safeUpstreamError(payload);
  return /insufficient\s+(?:credit|fund|balance)|no\s+(?:credit|fund)|credit.*(?:exhausted|balance)/i.test(
    `${upstream.code ?? ""} ${upstream.message ?? ""}`,
  );
}

export function normalizeOpenRouterHttpError(input: {
  status: number;
  payload?: unknown;
  retryAfter?: string | null;
  providerRequestId?: string;
}) {
  const details = {
    status: input.status,
    providerRequestId: input.providerRequestId,
    retryAfterMs: retryAfterMs(input.retryAfter ?? null),
  };
  if (isModerationError(input.payload))
    return riverflowError(
      "MODERATION_REJECTED",
      "The provider rejected the request under its content policy.",
      { ...details, retryable: false },
    );
  if (input.status === 402 || isInsufficientCreditError(input.payload))
    return riverflowError(
      "PROVIDER_COST_UNAVAILABLE",
      "OpenRouter has insufficient credits for this image request.",
      { ...details, retryable: false },
    );
  if (input.status === 401 || input.status === 403)
    return riverflowError(
      "OPENROUTER_AUTH_FAILED",
      "OpenRouter authentication failed.",
      { ...details, retryable: false },
    );
  if (input.status === 429)
    return riverflowError(
      "OPENROUTER_RATE_LIMITED",
      "OpenRouter temporarily rate limited the request.",
      { ...details, retryable: true },
    );
  if (input.status >= 500)
    return riverflowError(
      "OPENROUTER_PROVIDER_UNAVAILABLE",
      "The OpenRouter image provider is temporarily unavailable.",
      { ...details, retryable: true },
    );
  return riverflowError(
    "OPENROUTER_BAD_REQUEST",
    "OpenRouter rejected the image request.",
    { ...details, retryable: false },
  );
}

function normalizeNetworkError(error: unknown) {
  if (error instanceof RiverflowProviderError) return error;
  const name =
    error && typeof error === "object" && "name" in error
      ? String(error.name)
      : "";
  if (/AbortError|TimeoutError/i.test(name))
    return riverflowError(
      "OPENROUTER_TIMEOUT",
      "The OpenRouter image request timed out.",
      { retryable: true },
    );
  return riverflowError(
    "OPENROUTER_PROVIDER_UNAVAILABLE",
    "The OpenRouter image provider could not be reached.",
    { retryable: true },
  );
}

async function readJsonSafely(response: Response) {
  try {
    return await response.json();
  } catch {
    if (!response.ok) return undefined;
    throw riverflowError(
      "OPENROUTER_PROVIDER_UNAVAILABLE",
      "OpenRouter returned a malformed response.",
      {
        status: response.status,
        providerRequestId: response.headers.get("x-request-id") ?? undefined,
        retryable: true,
      },
    );
  }
}

export class OpenRouterImageClient {
  private readonly fetchImpl: OpenRouterFetch;
  private readonly timeoutMs: number;

  constructor(private readonly config: OpenRouterImageClientConfig) {
    this.fetchImpl = config.fetchImpl ?? fetch;
    this.timeoutMs = Math.min(
      300_000,
      Math.max(5_000, config.timeoutMs ?? 120_000),
    );
  }

  private headers() {
    if (!this.config.apiKey)
      throw riverflowError(
        "OPENROUTER_API_KEY_MISSING",
        "OpenRouter is not configured.",
      );
    return {
      Authorization: `Bearer ${this.config.apiKey}`,
      "Content-Type": "application/json",
      ...(this.config.siteUrl ? { "HTTP-Referer": this.config.siteUrl } : {}),
      ...(this.config.appName ? { "X-Title": this.config.appName } : {}),
    };
  }

  private async request(path: string, init: RequestInit) {
    try {
      const response = await this.fetchImpl(`${OPENROUTER_BASE_URL}${path}`, {
        ...init,
        headers: { ...this.headers(), ...(init.headers ?? {}) },
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      const providerRequestId =
        response.headers.get("x-request-id") ??
        response.headers.get("x-openrouter-request-id") ??
        undefined;
      const payload = await readJsonSafely(response);
      if (!response.ok)
        throw normalizeOpenRouterHttpError({
          status: response.status,
          payload,
          retryAfter: response.headers.get("retry-after"),
          providerRequestId,
        });
      return { payload, providerRequestId };
    } catch (error) {
      throw normalizeNetworkError(error);
    }
  }

  async getImageModelEndpoints(model: string) {
    const allowedModel = requireRiverflowModel(model);
    const pathModel = allowedModel
      .split("/")
      .map((part) => encodeURIComponent(part))
      .join("/");
    const response = await this.request(
      `/images/models/${pathModel}/endpoints`,
      { method: "GET" },
    );
    const root =
      response.payload && typeof response.payload === "object"
        ? (response.payload as Record<string, unknown>)
        : {};
    const wrapped =
      root.data && typeof root.data === "object"
        ? (root.data as Record<string, unknown>)
        : root;
    const endpoints = Array.isArray(wrapped.endpoints)
      ? (wrapped.endpoints as OpenRouterImageEndpointCapabilities[])
      : [];
    return {
      model: allowedModel,
      endpoints,
      providerRequestId: response.providerRequestId,
    };
  }

  async generateImage(body: Record<string, unknown>) {
    return this.request("/images", {
      method: "POST",
      body: JSON.stringify(body),
    });
  }
}
