import { AiMediaProviderError, normalizeHttpError } from "./errors";
import type { AiMediaProviderId } from "./types";

export type FetchLike = (
  input: string | URL | Request,
  init?: RequestInit,
) => Promise<Response>;

export async function fetchJsonWithTimeout<T = unknown>(input: {
  provider: AiMediaProviderId;
  url: string;
  init?: RequestInit;
  timeoutMs: number;
  fetchImpl?: FetchLike;
}): Promise<{ data: T; headers: Headers; status: number }> {
  const fetchFn = input.fetchImpl ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), input.timeoutMs);

  try {
    const response = await fetchFn(input.url, {
      ...input.init,
      signal: controller.signal,
    });
    const providerRequestId =
      response.headers.get("x-request-id") ??
      response.headers.get("request-id") ??
      undefined;

    let payload: unknown;
    const text = await response.text();
    if (text.length > 0) {
      try {
        payload = JSON.parse(text);
      } catch {
        payload = { message: text.slice(0, 500) };
      }
    }

    if (!response.ok) {
      const errorMessage = extractErrorMessage(payload);
      throw normalizeHttpError({
        provider: input.provider,
        status: response.status,
        message: errorMessage,
        providerRequestId,
        retryAfterHeader: response.headers.get("retry-after"),
      });
    }

    return {
      data: payload as T,
      headers: response.headers,
      status: response.status,
    };
  } catch (error) {
    if (error instanceof AiMediaProviderError) throw error;
    const errName =
      error && typeof error === "object" && "name" in error
        ? String(error.name)
        : "";
    if (/AbortError|TimeoutError/i.test(errName)) {
      throw new AiMediaProviderError({
        code: "TIMEOUT",
        provider: input.provider,
        message: `${input.provider} request timed out after ${input.timeoutMs}ms.`,
        retryable: true,
        fallbackEligible: true,
        cause: error,
      });
    }
    throw new AiMediaProviderError({
      code: "PROVIDER_UNAVAILABLE",
      provider: input.provider,
      message: `${input.provider} network request failed.`,
      retryable: true,
      fallbackEligible: true,
      cause: error,
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function downloadMediaBuffer(input: {
  provider: AiMediaProviderId;
  url: string;
  headers?: Record<string, string>;
  timeoutMs: number;
  maxBytes?: number;
  fetchImpl?: FetchLike;
}): Promise<{ buffer: Buffer; mimeType: string }> {
  const fetchFn = input.fetchImpl ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), input.timeoutMs);

  try {
    const response = await fetchFn(input.url, {
      method: "GET",
      headers: input.headers,
      signal: controller.signal,
    });
    if (!response.ok) {
      throw normalizeHttpError({
        provider: input.provider,
        status: response.status,
        message: `Failed to download media output (HTTP ${response.status}).`,
      });
    }
    const arrayBuffer = await response.arrayBuffer();
    const maxBytes = input.maxBytes ?? 100 * 1024 * 1024;
    if (arrayBuffer.byteLength === 0 || arrayBuffer.byteLength > maxBytes) {
      throw new AiMediaProviderError({
        code: "FAILED",
        provider: input.provider,
        message: `Downloaded media size (${arrayBuffer.byteLength} bytes) is out of allowed bounds.`,
        retryable: false,
        fallbackEligible: true,
      });
    }
    const mimeType =
      response.headers.get("content-type")?.split(";")[0]?.trim() ||
      "application/octet-stream";
    return { buffer: Buffer.from(arrayBuffer), mimeType };
  } catch (error) {
    if (error instanceof AiMediaProviderError) throw error;
    throw new AiMediaProviderError({
      code: "PROVIDER_UNAVAILABLE",
      provider: input.provider,
      message: `Failed to fetch generated media from ${input.provider}.`,
      retryable: true,
      fallbackEligible: true,
      cause: error,
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function withRetries<T>(input: {
  maxRetries: number;
  baseDelayMs?: number;
  sleep?: (ms: number) => Promise<void>;
  operation: (attempt: number) => Promise<T>;
}): Promise<{ result: T; retryCount: number }> {
  const baseDelayMs = input.baseDelayMs ?? 600;
  const sleep =
    input.sleep ??
    ((ms: number) => new Promise((resolve) => setTimeout(resolve, ms)));

  let attempt = 0;
  while (true) {
    try {
      const result = await input.operation(attempt);
      return { result, retryCount: attempt };
    } catch (error) {
      const canRetry =
        attempt < input.maxRetries &&
        error instanceof AiMediaProviderError &&
        error.retryable;
      if (!canRetry) throw error;
      const delayMs =
        error.retryAfterMs ?? Math.min(8_000, baseDelayMs * 2 ** attempt);
      attempt += 1;
      await sleep(delayMs);
    }
  }
}

export function extractErrorMessage(payload: unknown): string | undefined {
  if (!payload || typeof payload !== "object") return undefined;
  const root = payload as Record<string, unknown>;
  if (typeof root.message === "string" && root.message.trim()) {
    return root.message.trim();
  }
  if (typeof root.error === "string" && root.error.trim()) {
    return root.error.trim();
  }
  if (root.error && typeof root.error === "object") {
    const err = root.error as Record<string, unknown>;
    if (typeof err.message === "string" && err.message.trim()) {
      return err.message.trim();
    }
  }
  return undefined;
}

export function decodeBase64DataUrl(value: string): {
  buffer: Buffer;
  mimeType: string;
} {
  const match = value.match(/^data:([^;]+);base64,(.+)$/i);
  if (match) {
    return {
      mimeType: match[1]!.trim(),
      buffer: Buffer.from(match[2]!, "base64"),
    };
  }
  return {
    mimeType: "image/png",
    buffer: Buffer.from(value, "base64"),
  };
}
