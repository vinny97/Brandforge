import "server-only";

import type { ZodType } from "zod";
import { z } from "zod";

import { getServerEnvironment } from "@/lib/config/env";

/** Free Models Router — primary structured text path. */
export const DEFAULT_OPENROUTER_TEXT_MODEL = "openrouter/free";
/** Paid Luna via OpenRouter — second hop after free router fails. */
export const DEFAULT_OPENROUTER_LUNA_MODEL = "openai/gpt-5.6-luna";
/** Creative-brief-only OpenRouter fallback after Luna is unavailable. */
export const DEFAULT_OPENROUTER_CREATIVE_BRIEF_FALLBACK_MODEL =
  "qwen/qwen3.7-flash";

class OpenRouterTextRequestError extends Error {
  readonly endpoint = "https://openrouter.ai/api/v1/chat/completions";

  constructor(
    message: string,
    readonly status: number,
    readonly code?: string | number,
  ) {
    super(message);
    this.name = "OpenRouterTextRequestError";
  }
}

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
 * Creative briefs rely on the JSON-only prompt and local Zod validation because
 * their full schema is rejected by some OpenRouter providers.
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
  const usesCreativeBriefScaffold =
    input.schemaName === "creative_brief" ||
    input.schemaName === "creative_brief_scaffold";
  const shouldUseResponseFormat = !usesCreativeBriefScaffold;
  const schemaInstructions =
    usesCreativeBriefScaffold && jsonSchema
      ? `\n\nUse this JSON Schema exactly:\n${JSON.stringify(jsonSchema)}`
      : "";
  const system = `${input.system}

Respond with a single JSON object only (no markdown fences) that matches the
"${input.schemaName}" schema. All required fields must be present.${schemaInstructions}`;

  const isFreeRouter =
    model === "openrouter/free" || model.endsWith(":free") || model.includes("/free");

  // Route entirely through OpenRouter. Free router picks free models that
  // support the requested features (incl. structured outputs). Luna must use
  // OpenAI only; other paid models (such as Qwen) remain unpinned so OpenRouter
  // can select a healthy compatible host.
  const body: Record<string, unknown> = {
    model,
    temperature: isFreeRouter ? 0.3 : 0.4,
    ...(shouldUseResponseFormat ? { response_format: responseFormat } : {}),
    messages: [
      { role: "system", content: system },
      { role: "user", content: input.user },
    ],
  };
  const lunaModel =
    env.OPENROUTER_LUNA_MODEL?.trim() || DEFAULT_OPENROUTER_LUNA_MODEL;
  if (model === lunaModel) {
    body.provider = {
      order: ["openai"],
      allow_fallbacks: false,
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
    throw new OpenRouterTextRequestError(
      payload.error?.message ||
        `OpenRouter text request failed with HTTP ${response.status}.`,
      response.status,
      payload.error?.code,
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
