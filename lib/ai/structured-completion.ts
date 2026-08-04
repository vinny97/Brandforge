import "server-only";

import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import { z, type ZodType } from "zod";

import {
  generateGeminiJson,
  isGeminiConfigured,
  shouldFallbackToGemini,
} from "@/lib/ai/gemini-client";
import { getServerEnvironment } from "@/lib/config/env";

export type StructuredCompletionResult<T> = {
  data: T;
  provider: "openai" | "gemini";
  model: string;
  /** Provider attribution for diagnostics (not customer-facing). */
  requestedProvider: "openai" | "gemini";
  providerAttempted: Array<"openai" | "gemini">;
  providerUsed: "openai" | "gemini";
  fallbackUsed: boolean;
  fallbackReason: string | null;
};

/**
 * Structured JSON completion with OpenAI as primary and Gemini as fallback
 * when OpenAI is missing, out of credits, or otherwise unavailable.
 */
export async function completeStructuredJson<T>(input: {
  schema: ZodType<T>;
  schemaName: string;
  system: string;
  user: unknown;
  openAiModel?: string;
  geminiModel?: string;
}): Promise<StructuredCompletionResult<T>> {
  const env = getServerEnvironment();
  const userContent =
    typeof input.user === "string" ? input.user : JSON.stringify(input.user);
  const openAiModel = input.openAiModel ?? env.OPENAI_TEXT_MODEL;
  let openAiError: unknown;

  if (env.OPENAI_API_KEY) {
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
        requestedProvider: "openai",
        providerAttempted: ["openai"],
        providerUsed: "openai",
        fallbackUsed: false,
        fallbackReason: null,
      };
    } catch (error) {
      openAiError = error;
      if (!isGeminiConfigured(env) || !shouldFallbackToGemini(error)) {
        throw error;
      }
      console.error("OpenAI structured completion failed; falling back to Gemini", {
        schema: input.schemaName,
        message: error instanceof Error ? error.message : "unknown",
      });
    }
  }

  if (!isGeminiConfigured(env)) {
    throw (
      openAiError ??
      new Error(
        "No text provider is configured. Set OPENAI_API_KEY or GEMINI_API_KEY.",
      )
    );
  }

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
    requestedProvider: env.OPENAI_API_KEY ? "openai" : "gemini",
    providerAttempted: openAiError ? ["openai", "gemini"] : ["gemini"],
    providerUsed: "gemini",
    fallbackUsed: Boolean(openAiError),
    fallbackReason: openAiError
      ? openAiError instanceof Error
        ? openAiError.message
        : "OpenAI unavailable"
      : null,
  };
}
