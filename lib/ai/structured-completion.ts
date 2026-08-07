import "server-only";

import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import { z, type ZodType } from "zod";

import {
  generateGeminiJson,
  isGeminiConfigured,
  shouldFallbackToGemini,
} from "@/lib/ai/gemini-client";
import {
  generateOpenRouterStructuredJson,
  isOpenRouterTextConfigured,
  shouldFallbackToOpenRouterText,
} from "@/lib/ai/openrouter-text-client";
import { normaliseCreativeBrief } from "@/lib/ai/creative-brief-normalizer";
import { getServerEnvironment } from "@/lib/config/env";

export type StructuredTextProvider = "openrouter" | "openai" | "gemini";

export type StructuredCompletionResult<T> = {
  data: T;
  provider: StructuredTextProvider;
  model: string;
  /** Provider attribution for diagnostics (not customer-facing). */
  requestedProvider: StructuredTextProvider;
  providerAttempted: StructuredTextProvider[];
  providerUsed: StructuredTextProvider;
  fallbackUsed: boolean;
  fallbackReason: string | null;
};

function logTextProvider(message: string, details?: Record<string, unknown>) {
  // Single-string console.error so Trigger.dev always surfaces it in the UI.
  const suffix = details
    ? ` ${JSON.stringify(details)}`
    : "";
  console.error(`[structured-text] ${message}${suffix}`);
}

function coerceForSchema(schemaName: string, value: unknown): unknown {
  if (schemaName === "creative_brief") return normaliseCreativeBrief(value);
  return value;
}

/**
 * Structured JSON completion — OpenRouter is primary for all text.
 * 1. OpenRouter (default Luna) — always first when OPENROUTER_API_KEY is set
 * 2. OpenAI direct — paid fallback only
 * 3. Gemini — last resort, and only when FEATURE_GEMINI_TEXT_FALLBACK=true
 *    (default off when OpenRouter is configured, so free-tier Gemini cannot
 *    silently take over creative planning)
 */
function isGeminiTextFallbackEnabled(
  env: ReturnType<typeof getServerEnvironment>,
  openRouterReady: boolean,
): boolean {
  const flag = process.env.FEATURE_GEMINI_TEXT_FALLBACK?.trim().toLowerCase();
  if (flag === "true") return true;
  if (flag === "false") return false;
  // When OpenRouter is the primary path, do not fall through to free Gemini.
  if (openRouterReady) return false;
  return isGeminiConfigured(env);
}

export async function completeStructuredJson<T>(input: {
  schema: ZodType<T>;
  schemaName: string;
  system: string;
  user: unknown;
  openAiModel?: string;
  geminiModel?: string;
  openRouterModel?: string;
}): Promise<StructuredCompletionResult<T>> {
  const env = getServerEnvironment();
  const userContent =
    typeof input.user === "string" ? input.user : JSON.stringify(input.user);
  const openAiModel = input.openAiModel ?? env.OPENAI_TEXT_MODEL;
  const attempted: StructuredTextProvider[] = [];
  let lastError: unknown;
  const openRouterReady = isOpenRouterTextConfigured(env);
  const geminiFallback = isGeminiTextFallbackEnabled(env, openRouterReady);
  const requestedProvider: StructuredTextProvider = openRouterReady
    ? "openrouter"
    : env.OPENAI_API_KEY
      ? "openai"
      : "gemini";

  logTextProvider("starting", {
    schema: input.schemaName,
    requestedProvider,
    openRouterConfigured: openRouterReady,
    openAiConfigured: Boolean(env.OPENAI_API_KEY),
    geminiFallbackEnabled: geminiFallback,
    geminiConfigured: isGeminiConfigured(env),
  });

  // 1) OpenRouter primary
  if (openRouterReady) {
    attempted.push("openrouter");
    try {
      const result = await generateOpenRouterStructuredJson({
        schema: input.schema,
        schemaName: input.schemaName,
        system: input.system,
        user: userContent,
        model: input.openRouterModel ?? env.OPENROUTER_TEXT_MODEL,
        coerce: (value) => coerceForSchema(input.schemaName, value),
      });
      logTextProvider("OpenRouter succeeded", {
        schema: input.schemaName,
        model: result.model,
      });
      return {
        data: result.data,
        provider: "openrouter",
        model: result.model,
        requestedProvider,
        providerAttempted: attempted,
        providerUsed: "openrouter",
        fallbackUsed: false,
        fallbackReason: null,
      };
    } catch (error) {
      lastError = error;
      const message =
        error instanceof Error ? error.message : "OpenRouter unavailable";
      logTextProvider(
        `OpenRouter structured completion failed; falling back to OpenAI: ${message}`,
        { schema: input.schemaName },
      );
      const canFallback =
        Boolean(env.OPENAI_API_KEY) || geminiFallback;
      if (!canFallback) {
        logTextProvider(
          `OpenRouter failed and no paid fallback is enabled: ${message}`,
          { schema: input.schemaName },
        );
        throw error;
      }
      // Prefer falling through for flaky/schema OpenRouter failures.
      if (
        !shouldFallbackToOpenRouterText(error) &&
        !shouldFallbackToGemini(error) &&
        !isTransientProviderError(error)
      ) {
        if (!/schema|json|parse|invalid/i.test(message)) throw error;
      }
    }
  } else {
    logTextProvider(
      "OpenRouter not configured (OPENROUTER_API_KEY missing/too short); using OpenAI" +
        (geminiFallback ? "/Gemini" : " only"),
      { schema: input.schemaName },
    );
  }

  // 2) OpenAI direct fallback (paid).
  if (env.OPENAI_API_KEY) {
    attempted.push("openai");
    try {
      const client = new OpenAI({
        apiKey: env.OPENAI_API_KEY,
        timeout: env.OPENAI_REQUEST_TIMEOUT_MS,
        maxRetries: 0,
      });
      const response = await client.responses.parse({
        model: openAiModel,
        input: [
          { role: "system", content: input.system },
          { role: "user", content: userContent },
        ],
        text: {
          format: zodTextFormat(input.schema, input.schemaName),
        },
      });
      if (!response.output_parsed) {
        throw new Error("OpenAI returned no parsed structured output.");
      }
      const coerced = coerceForSchema(input.schemaName, response.output_parsed);
      logTextProvider("OpenAI succeeded", {
        schema: input.schemaName,
        model: openAiModel,
        fallbackUsed: attempted.length > 1,
      });
      return {
        data: input.schema.parse(coerced),
        provider: "openai",
        model: openAiModel,
        requestedProvider,
        providerAttempted: attempted,
        providerUsed: "openai",
        fallbackUsed: attempted.length > 1,
        fallbackReason: lastError
          ? lastError instanceof Error
            ? lastError.message
            : "OpenRouter unavailable"
          : null,
      };
    } catch (error) {
      lastError = error;
      const message =
        error instanceof Error ? error.message : "OpenAI unavailable";
      if (!geminiFallback || !shouldFallbackToGemini(error)) {
        logTextProvider(
          `OpenAI structured completion failed (Gemini fallback disabled or not applicable): ${message}`,
          { schema: input.schemaName, geminiFallback },
        );
        throw error;
      }
      logTextProvider(
        `OpenAI structured completion failed; falling back to Gemini: ${message}`,
        { schema: input.schemaName },
      );
    }
  }

  // 3) Gemini last resort — only when explicitly allowed (never default when OR is primary).
  if (geminiFallback && isGeminiConfigured(env)) {
    attempted.push("gemini");
    const jsonSchema = z.toJSONSchema(input.schema);
    const geminiModel = input.geminiModel ?? env.GEMINI_TEXT_MODEL;
    const raw = await generateGeminiJson({
      system: input.system,
      user: userContent,
      jsonSchema,
      model: geminiModel,
    });
    const coerced = coerceForSchema(input.schemaName, raw);
    logTextProvider("Gemini succeeded", {
      schema: input.schemaName,
      model: geminiModel,
      fallbackUsed: attempted.length > 1,
    });
    return {
      data: input.schema.parse(coerced),
      provider: "gemini",
      model: geminiModel,
      requestedProvider,
      providerAttempted: attempted,
      providerUsed: "gemini",
      fallbackUsed: attempted.length > 1,
      fallbackReason: lastError
        ? lastError instanceof Error
          ? lastError.message
          : "Upstream provider unavailable"
        : null,
    };
  }

  throw (
    lastError ??
    new Error(
      "No text provider is configured. Set OPENROUTER_API_KEY (primary) or OPENAI_API_KEY.",
    )
  );
}

function isTransientProviderError(error: unknown): boolean {
  return shouldFallbackToGemini(error) || shouldFallbackToOpenRouterText(error);
}
