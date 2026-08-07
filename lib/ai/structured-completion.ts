import "server-only";

import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import { z, type ZodType } from "zod";

import {
  generateGeminiJson,
  isGeminiConfigured,
  isGoogleVertexConfigured,
  shouldFallbackToGemini,
} from "@/lib/ai/gemini-client";
import {
  DEFAULT_OPENROUTER_LUNA_MODEL,
  DEFAULT_OPENROUTER_TEXT_MODEL,
  generateOpenRouterStructuredJson,
  isOpenRouterTextConfigured,
  shouldFallbackToOpenRouterText,
} from "@/lib/ai/openrouter-text-client";
import { normaliseCreativeBrief } from "@/lib/ai/creative-brief-normalizer";
import { getServerEnvironment } from "@/lib/config/env";

export type StructuredTextProvider =
  | "google_vertex"
  | "openrouter"
  | "openai"
  | "gemini";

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
 * Structured JSON completion order:
 * 1. Google Vertex AI (GOOGLE_API_KEY + GOOGLE_CLOUD_PROJECT)
 * 2. OpenRouter free (`openrouter/free`)
 * 3. OpenRouter Luna (`openai/gpt-5.6-luna` / OPENROUTER_LUNA_MODEL)
 * 4. OpenAI direct (optional)
 * 5. Legacy AI Studio GEMINI_API_KEY only if Vertex is not configured
 */
export async function completeStructuredJson<T>(input: {
  schema: ZodType<T>;
  schemaName: string;
  system: string;
  user: unknown;
  openAiModel?: string;
  geminiModel?: string;
  openRouterModel?: string;
  /** business_profile uses GEMINI_BUSINESS_PROFILE_MODEL on Vertex. */
  purpose?: "business_profile" | "general";
}): Promise<StructuredCompletionResult<T>> {
  const env = getServerEnvironment();
  const userContent =
    typeof input.user === "string" ? input.user : JSON.stringify(input.user);
  const openAiModel = input.openAiModel ?? env.OPENAI_TEXT_MODEL;
  const attempted: StructuredTextProvider[] = [];
  let lastError: unknown;
  const vertexReady = isGoogleVertexConfigured(env);
  const openRouterReady = isOpenRouterTextConfigured(env);
  const studioReady = Boolean(env.GEMINI_API_KEY?.trim()) && !vertexReady;
  const requestedProvider: StructuredTextProvider = vertexReady
    ? "google_vertex"
    : openRouterReady
      ? "openrouter"
      : env.OPENAI_API_KEY
        ? "openai"
        : "gemini";

  const vertexModel =
    input.geminiModel?.trim() ||
    (input.purpose === "business_profile" ||
    input.schemaName === "business_profile_from_evidence"
      ? env.GEMINI_BUSINESS_PROFILE_MODEL || env.GEMINI_TEXT_MODEL
      : env.GEMINI_TEXT_MODEL);

  logTextProvider("starting", {
    schema: input.schemaName,
    requestedProvider,
    vertexConfigured: vertexReady,
    openRouterConfigured: openRouterReady,
    openAiConfigured: Boolean(env.OPENAI_API_KEY),
    studioConfigured: studioReady,
    vertexModel,
  });

  // 1) Google Vertex AI (Cloud project + API key) — primary text path
  if (vertexReady) {
    attempted.push("google_vertex");
    try {
      const jsonSchema = z.toJSONSchema(input.schema);
      const raw = await generateGeminiJson({
        system: input.system,
        user: userContent,
        jsonSchema,
        model: vertexModel,
        purpose:
          input.purpose === "business_profile" ||
          input.schemaName === "business_profile_from_evidence"
            ? "business_profile"
            : "general",
      });
      const coerced = coerceForSchema(input.schemaName, raw);
      logTextProvider("Google Vertex succeeded", {
        schema: input.schemaName,
        model: vertexModel,
      });
      return {
        data: input.schema.parse(coerced),
        provider: "google_vertex",
        model: vertexModel,
        requestedProvider,
        providerAttempted: attempted,
        providerUsed: "google_vertex",
        fallbackUsed: false,
        fallbackReason: null,
      };
    } catch (error) {
      lastError = error;
      const message =
        error instanceof Error ? error.message : "Google Vertex unavailable";
      logTextProvider(
        `Google Vertex structured completion failed; trying next provider: ${message}`,
        { schema: input.schemaName, model: vertexModel },
      );
      const canFallback =
        openRouterReady || Boolean(env.OPENAI_API_KEY) || studioReady;
      if (!canFallback) throw error;
    }
  }

  // 2–3) OpenRouter: free first, then Luna
  if (openRouterReady) {
    const freeModel =
      input.openRouterModel?.trim() ||
      env.OPENROUTER_TEXT_MODEL?.trim() ||
      DEFAULT_OPENROUTER_TEXT_MODEL;
    const lunaModel =
      env.OPENROUTER_LUNA_MODEL?.trim() || DEFAULT_OPENROUTER_LUNA_MODEL;
    const openRouterModels = [
      freeModel,
      // Only add Luna if it's a different model id
      ...(lunaModel !== freeModel ? [lunaModel] : []),
    ];

    for (let index = 0; index < openRouterModels.length; index += 1) {
      const model = openRouterModels[index]!;
      const label = index === 0 ? "OpenRouter free" : "OpenRouter Luna";
      attempted.push("openrouter");
      try {
        const result = await generateOpenRouterStructuredJson({
          schema: input.schema,
          schemaName: input.schemaName,
          system: input.system,
          user: userContent,
          model,
          coerce: (value) => coerceForSchema(input.schemaName, value),
        });
        logTextProvider(`${label} succeeded`, {
          schema: input.schemaName,
          model: result.model,
          requestedModel: model,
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
              : "Previous provider unavailable"
            : null,
        };
      } catch (error) {
        lastError = error;
        const message =
          error instanceof Error ? error.message : "OpenRouter unavailable";
        const hasMoreOpenRouter = index < openRouterModels.length - 1;
        logTextProvider(
          `${label} failed (${model}); ${
            hasMoreOpenRouter ? "trying OpenRouter Luna" : "trying next provider"
          }: ${message}`,
          { schema: input.schemaName },
        );
        if (hasMoreOpenRouter) {
          // Always try Luna after free fails (quota, schema, rate limit, etc.)
          continue;
        }
        const canFallback = Boolean(env.OPENAI_API_KEY) || studioReady;
        if (!canFallback) throw error;
        if (
          !shouldFallbackToOpenRouterText(error) &&
          !shouldFallbackToGemini(error) &&
          !isTransientProviderError(error)
        ) {
          if (!/schema|json|parse|invalid/i.test(message)) throw error;
        }
      }
    }
  }

  // 3) OpenAI direct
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
            : "Upstream unavailable"
          : null,
      };
    } catch (error) {
      lastError = error;
      const message =
        error instanceof Error ? error.message : "OpenAI unavailable";
      if (!studioReady || !shouldFallbackToGemini(error)) {
        logTextProvider(
          `OpenAI structured completion failed: ${message}`,
          { schema: input.schemaName },
        );
        throw error;
      }
      logTextProvider(
        `OpenAI structured completion failed; falling back to AI Studio: ${message}`,
        { schema: input.schemaName },
      );
    }
  }

  // 4) Legacy AI Studio key only (no Vertex)
  if (studioReady && isGeminiConfigured(env)) {
    attempted.push("gemini");
    const jsonSchema = z.toJSONSchema(input.schema);
    const raw = await generateGeminiJson({
      system: input.system,
      user: userContent,
      jsonSchema,
      model: vertexModel,
      purpose:
        input.purpose === "business_profile" ||
        input.schemaName === "business_profile_from_evidence"
          ? "business_profile"
          : "general",
    });
    const coerced = coerceForSchema(input.schemaName, raw);
    logTextProvider("AI Studio Gemini succeeded", {
      schema: input.schemaName,
      model: vertexModel,
      fallbackUsed: attempted.length > 1,
    });
    return {
      data: input.schema.parse(coerced),
      provider: "gemini",
      model: vertexModel,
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
      "No text provider is configured. Set GOOGLE_API_KEY + GOOGLE_CLOUD_PROJECT (Vertex), OPENROUTER_API_KEY, or OPENAI_API_KEY.",
    )
  );
}

function isTransientProviderError(error: unknown): boolean {
  return shouldFallbackToGemini(error) || shouldFallbackToOpenRouterText(error);
}
