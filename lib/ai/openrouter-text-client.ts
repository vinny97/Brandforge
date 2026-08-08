import "server-only";

import type { ZodType } from "zod";
import { z } from "zod";

import { getServerEnvironment } from "@/lib/config/env";

/** Free Models Router — primary structured text path. */
export const DEFAULT_OPENROUTER_TEXT_MODEL = "openrouter/free";
/** Paid Luna via OpenRouter — second hop after free router fails. */
export const DEFAULT_OPENROUTER_LUNA_MODEL = "openai/gpt-5.6-luna";

function readOpenRouterApiKey(
  env: { OPENROUTER_API_KEY?: string } = getServerEnvironment(),
): string | undefined {
  // Prefer parsed env, but also read process.env in case of deploy/cache quirks.
  const fromEnv = env.OPENROUTER_API_KEY?.trim();
  const fromProcess =
    typeof process !== "undefined"
      ? process.env.OPENROUTER_API_KEY?.trim()
      : undefined;
  const key = fromEnv || fromProcess;
  return key && key.length >= 20 ? key : undefined;
}

export function isOpenRouterTextConfigured(
  env: { OPENROUTER_API_KEY?: string } = getServerEnvironment(),
): boolean {
  return Boolean(readOpenRouterApiKey(env));
}

/** Whether a provider failure should continue through the OpenRouter hops / chain. */
export function shouldFallbackToOpenRouterText(error: unknown): boolean {
  if (!error) return true;
  const status =
    typeof error === "object" && error && "status" in error
      ? Number((error as { status?: unknown }).status)
      : 0;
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
    message.includes("not configured") ||
    message.includes("invalid json") ||
    message.includes("schema")
  );
}

function stripCodeFences(content: string) {
  const trimmed = content.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)```$/i);
  return (fenced?.[1] ?? trimmed).trim();
}

/**
 * Primary structured JSON via OpenRouter (default Luna).
 * Prefer json_schema when possible; fall back to json_object.
 * Do not hard-pin only OpenAI as host — that made Luna fail whenever OpenAI
 * was rate-limited on OpenRouter, then fail again on direct OpenAI.
 */
export async function generateOpenRouterStructuredJson<T>(input: {
  schema: ZodType<T>;
  schemaName: string;
  system: string;
  user: string;
  model?: string;
  apiKey?: string;
  timeoutMs?: number;
  /** Soft pre-parse coercion (e.g. creative brief normaliser). */
  coerce?: (value: unknown) => unknown;
}): Promise<{ data: T; model: string; provider: "openrouter" }> {
  const env = getServerEnvironment();
  const apiKey = input.apiKey?.trim() || readOpenRouterApiKey(env);
  if (!apiKey) {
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

  let jsonSchema: Record<string, unknown> | undefined;
  try {
    jsonSchema = z.toJSONSchema(input.schema) as Record<string, unknown>;
  } catch {
    jsonSchema = undefined;
  }

  const responseFormat = jsonSchema
    ? {
        type: "json_schema" as const,
        json_schema: {
          name: input.schemaName.slice(0, 64),
          strict: false,
          schema: jsonSchema,
        },
      }
    : { type: "json_object" as const };

  const isFreeRouter =
    model === "openrouter/free" || model.endsWith(":free") || model.includes("/free");

  // Route entirely through OpenRouter. Free router picks free models that
  // support the requested features (incl. structured outputs). Paid models
  // prefer OpenAI/Anthropic hosts on OpenRouter.
  const body: Record<string, unknown> = {
    model,
    temperature: isFreeRouter ? 0.3 : 0.4,
    response_format: responseFormat,
    messages: [
      { role: "system", content: system },
      { role: "user", content: input.user },
    ],
  };
  if (!isFreeRouter) {
    body.provider = {
      order: ["openai", "anthropic", "google-vertex", "google-ai-studio"],
      allow_fallbacks: true,
    };
  }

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
    body: JSON.stringify(body),
  });

  const payload = (await response.json()) as {
    error?: { message?: string; code?: string | number };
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
    parsed = JSON.parse(stripCodeFences(content));
  } catch {
    throw new Error("OpenRouter returned invalid JSON.");
  }

  const coerced = input.coerce ? input.coerce(parsed) : parsed;
  try {
    return {
      data: input.schema.parse(coerced),
      model: payload.model || model,
      provider: "openrouter",
    };
  } catch (error) {
    // One more attempt on raw parse result for diagnostics.
    const detail =
      error instanceof Error ? error.message : "schema validation failed";
    throw new Error(`OpenRouter JSON failed schema (${input.schemaName}): ${detail}`);
  }
}
