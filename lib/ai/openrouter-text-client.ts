import "server-only";

import type { ZodType } from "zod";

import { getServerEnvironment } from "@/lib/config/env";

export const DEFAULT_OPENROUTER_TEXT_MODEL = "openai/gpt-5.6-luna";

export function isOpenRouterTextConfigured(
  env: { OPENROUTER_API_KEY?: string } = getServerEnvironment(),
) {
  return Boolean(env.OPENROUTER_API_KEY?.trim());
}

/** Whether a Gemini (or other) failure should try OpenRouter text. */
export function shouldFallbackToOpenRouterText(error: unknown): boolean {
  if (!error) return true;
  const status =
    typeof error === "object" && error && "status" in error
      ? Number((error as { status?: unknown }).status)
      : 0;
  // Auth/config errors on Gemini should not burn OpenRouter; still allow
  // missing-key style empty messages through when Gemini was never tried.
  if (status === 401 || status === 403) return true;
  if (status === 402 || status === 429 || status >= 500) return true;
  const message =
    error instanceof Error
      ? error.message.toLowerCase()
      : typeof error === "string"
        ? error.toLowerCase()
        : String(
            typeof error === "object" && error && "message" in error
              ? (error as { message?: unknown }).message
              : "",
          ).toLowerCase();
  if (!message) return true;
  return (
    message.includes("insufficient") ||
    message.includes("quota") ||
    message.includes("billing") ||
    message.includes("credit") ||
    message.includes("resource_exhausted") ||
    message.includes("rate limit") ||
    message.includes("timeout") ||
    message.includes("temporar") ||
    message.includes("overloaded") ||
    message.includes("unavailable") ||
    message.includes("failed") ||
    message.includes("econn") ||
    message.includes("fetch failed") ||
    message.includes("not configured")
  );
}

/**
 * Primary structured JSON via OpenRouter, forced onto the OpenAI provider only
 * (no Azure / other hosts for the same model slug).
 */
export async function generateOpenRouterStructuredJson<T>(input: {
  schema: ZodType<T>;
  schemaName: string;
  system: string;
  user: string;
  model?: string;
  apiKey?: string;
  timeoutMs?: number;
}): Promise<{ data: T; model: string; provider: "openrouter" }> {
  const env = getServerEnvironment();
  const apiKey = input.apiKey ?? env.OPENROUTER_API_KEY;
  if (!apiKey?.trim()) {
    throw new Error("OPENROUTER_API_KEY is not configured.");
  }
  const model =
    input.model?.trim() ||
    env.OPENROUTER_TEXT_MODEL?.trim() ||
    DEFAULT_OPENROUTER_TEXT_MODEL;
  const timeoutMs = input.timeoutMs ?? env.OPENAI_REQUEST_TIMEOUT_MS;

  const system = `${input.system}

Respond with a single JSON object only (no markdown fences) that matches the
"${input.schemaName}" schema. All required fields must be present.`;

  // Use fetch so OpenRouter-only `provider` routing is never stripped by the SDK.
  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    signal: AbortSignal.timeout(timeoutMs),
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      ...(env.OPENROUTER_SITE_URL
        ? { "HTTP-Referer": env.OPENROUTER_SITE_URL }
        : {}),
      "X-Title": env.OPENROUTER_APP_NAME,
    },
    body: JSON.stringify({
      model,
      temperature: 0.4,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: system },
        { role: "user", content: input.user },
      ],
      // Force OpenAI as the only serving provider for this model.
      provider: {
        order: ["openai"],
        allow_fallbacks: false,
      },
    }),
  });

  const payload = (await response.json()) as {
    error?: { message?: string };
    model?: string;
    choices?: Array<{ message?: { content?: string | null } }>;
  };
  if (!response.ok) {
    throw new Error(
      payload.error?.message ||
        `OpenRouter text request failed with HTTP ${response.status}.`,
    );
  }

  const content = payload.choices?.[0]?.message?.content?.trim();
  if (!content) {
    throw new Error("OpenRouter returned no text content.");
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    throw new Error("OpenRouter returned invalid JSON.");
  }
  return {
    data: input.schema.parse(parsed),
    model: payload.model || model,
    provider: "openrouter",
  };
}
