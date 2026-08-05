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

export type StructuredTextProvider = "openai" | "gemini" | "openrouter";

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
 * 1. OpenAI (direct) when configured
 * 2. Gemini when OpenAI is missing/out of credits/unavailable
 * 3. OpenRouter `openai/gpt-5.6-luna` (OpenAI provider only) when Gemini
 *    fails or is out of credits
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
  const requestedProvider: StructuredTextProvider = env.OPENAI_API_KEY
    ? "openai"
    : isGeminiConfigured(env)
      ? "gemini"
      : "openrouter";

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
        fallbackUsed: false,
        fallbackReason: null,
      };
    } catch (error) {
      lastError = error;
      if (!shouldFallbackToGemini(error) && !shouldFallbackToOpenRouterText(error)) {
        throw error;
      }
      console.error(
        "OpenAI structured completion failed; trying fallback providers",
        {
          schema: input.schemaName,
          message: error instanceof Error ? error.message : "unknown",
        },
      );
    }
  }

  if (isGeminiConfigured(env)) {
    attempted.push("gemini");
    try {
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
            : "Primary provider unavailable"
          : null,
      };
    } catch (error) {
      lastError = error;
      if (
        !isOpenRouterTextConfigured(env) ||
        !shouldFallbackToOpenRouterText(error)
      ) {
        throw error;
      }
      console.error(
        "Gemini structured completion failed; falling back to OpenRouter OpenAI Luna",
        {
          schema: input.schemaName,
          message: error instanceof Error ? error.message : "unknown",
        },
      );
    }
  }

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
        fallbackUsed: attempted.length > 1,
        fallbackReason: lastError
          ? lastError instanceof Error
            ? lastError.message
            : "Upstream provider unavailable"
          : null,
      };
    } catch (error) {
      lastError = error;
      throw error;
    }
  }

  throw (
    lastError ??
    new Error(
      "No text provider is configured. Set OPENAI_API_KEY, GEMINI_API_KEY, or OPENROUTER_API_KEY.",
    )
  );
}
