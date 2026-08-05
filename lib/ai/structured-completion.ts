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

/**
 * Structured JSON completion:
 * 1. OpenRouter `openai/gpt-5.6-luna` (OpenAI provider only) — primary
 * 2. OpenAI direct — fallback
 * 3. Gemini — last resort when both of the above fail or are missing
 */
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
  const requestedProvider: StructuredTextProvider = isOpenRouterTextConfigured(
    env,
  )
    ? "openrouter"
    : env.OPENAI_API_KEY
      ? "openai"
      : "gemini";

  // 1) OpenRouter primary — cheap OpenAI Luna, forced onto OpenAI only.
  if (isOpenRouterTextConfigured(env)) {
    attempted.push("openrouter");
    try {
      const result = await generateOpenRouterStructuredJson({
        schema: input.schema,
        schemaName: input.schemaName,
        system: input.system,
        user: userContent,
        model: input.openRouterModel ?? env.OPENROUTER_TEXT_MODEL,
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
      const canFallback =
        Boolean(env.OPENAI_API_KEY) || isGeminiConfigured(env);
      if (!canFallback || !shouldFallbackToOpenRouterText(error)) {
        // shouldFallbackToOpenRouterText is also a good "transient" detector
        // for OpenRouter failures; if it is not fallback-worthy, rethrow.
        if (!canFallback) throw error;
        if (!shouldFallbackToGemini(error) && !isTransientProviderError(error)) {
          throw error;
        }
      }
      console.error(
        "OpenRouter structured completion failed; falling back to OpenAI",
        {
          schema: input.schemaName,
          message: error instanceof Error ? error.message : "unknown",
        },
      );
    }
  }

  // 2) OpenAI direct fallback.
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
      return {
        data: input.schema.parse(response.output_parsed),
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
      if (!isGeminiConfigured(env) || !shouldFallbackToGemini(error)) {
        throw error;
      }
      console.error(
        "OpenAI structured completion failed; falling back to Gemini",
        {
          schema: input.schemaName,
          message: error instanceof Error ? error.message : "unknown",
        },
      );
    }
  }

  // 3) Gemini last resort.
  if (isGeminiConfigured(env)) {
    attempted.push("gemini");
    const jsonSchema = z.toJSONSchema(input.schema);
    const geminiModel = input.geminiModel ?? env.GEMINI_TEXT_MODEL;
    const raw = await generateGeminiJson({
      system: input.system,
      user: userContent,
      jsonSchema,
      model: geminiModel,
    });
    return {
      data: input.schema.parse(raw),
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
      "No text provider is configured. Set OPENROUTER_API_KEY, OPENAI_API_KEY, or GEMINI_API_KEY.",
    )
  );
}

function isTransientProviderError(error: unknown): boolean {
  return shouldFallbackToGemini(error) || shouldFallbackToOpenRouterText(error);
}
