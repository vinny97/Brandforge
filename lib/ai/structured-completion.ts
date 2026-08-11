import "server-only";

import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import { z, type ZodType } from "zod";

import {
  generateGeminiJson,
  GeminiProviderError,
  isGeminiConfigured,
  isGeminiQuotaError,
  isGoogleVertexConfigured,
  shouldFallbackToGemini,
} from "@/lib/ai/gemini-client";
import {
  DEFAULT_OPENROUTER_CREATIVE_BRIEF_FALLBACK_MODEL,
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

/** Controls whether a call may use the non-OpenRouter safety-net providers. */
export type StructuredCompletionFallbackPolicy = "default" | "openrouter_only";

/** One failed provider attempt — kept on the final error and job internal_message. */
export type ProviderAttemptFailure = {
  provider: StructuredTextProvider;
  model?: string;
  endpoint?: string | null;
  status?: number | null;
  code?: string | null;
  message: string;
};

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
  /** Optional endpoint for Gemini/Vertex diagnostics. */
  endpoint?: string | null;
  /** Prior provider failures when fallback eventually succeeded. */
  priorFailures?: ProviderAttemptFailure[];
};

/**
 * Thrown when every text provider fails (or the last one fails with no fallback).
 * `message` includes the full attempt chain so generation_jobs.internal_error_message
 * shows why Vertex failed even if OpenAI was the last hop.
 */
export class StructuredCompletionError extends Error {
  readonly schemaName: string;
  readonly attempts: ProviderAttemptFailure[];
  readonly requestedProvider: StructuredTextProvider;
  readonly cause?: unknown;

  constructor(input: {
    schemaName: string;
    attempts: ProviderAttemptFailure[];
    requestedProvider: StructuredTextProvider;
    cause?: unknown;
  }) {
    const chain =
      input.attempts.length > 0
        ? input.attempts
            .map((attempt) => {
              const parts = [
                attempt.provider,
                attempt.model ? `model=${attempt.model}` : null,
                attempt.endpoint ? `endpoint=${attempt.endpoint}` : null,
                attempt.status != null ? `status=${attempt.status}` : null,
                attempt.code ? `code=${attempt.code}` : null,
                attempt.message.slice(0, 280),
              ].filter(Boolean);
              return parts.join(" ");
            })
            .join(" || ")
        : "no providers attempted";
    super(
      `Structured completion failed [${input.schemaName}] requested=${input.requestedProvider}: ${chain}`,
    );
    this.name = "StructuredCompletionError";
    this.schemaName = input.schemaName;
    this.attempts = input.attempts;
    this.requestedProvider = input.requestedProvider;
    this.cause = input.cause;
  }
}

function logTextProvider(message: string, details?: Record<string, unknown>) {
  // Single-string console.error so Trigger.dev always surfaces it in the UI.
  const suffix = details ? ` ${JSON.stringify(details)}` : "";
  console.error(`[structured-text] ${message}${suffix}`);
}

function describeProviderError(error: unknown): {
  message: string;
  status?: number | null;
  code?: string | null;
  endpoint?: string | null;
  mode?: string | null;
} {
  if (error instanceof GeminiProviderError) {
    return {
      message: error.message.slice(0, 500),
      status: error.status,
      code: error.code ?? null,
      endpoint: error.endpoint,
      mode: error.mode,
    };
  }
  if (error instanceof Error) {
    const status =
      "status" in error &&
      typeof (error as { status?: unknown }).status === "number"
        ? Number((error as { status: number }).status)
        : null;
    return {
      message: error.message.slice(0, 500),
      status,
      code:
        "code" in error &&
        (typeof (error as { code?: unknown }).code === "string" ||
          typeof (error as { code?: unknown }).code === "number")
          ? String((error as { code: string | number }).code)
          : null,
      endpoint:
        "endpoint" in error &&
        typeof (error as { endpoint?: unknown }).endpoint === "string"
          ? String((error as { endpoint: string }).endpoint)
          : null,
    };
  }
  return { message: String(error).slice(0, 500) };
}

function recordAttemptFailure(
  log: ProviderAttemptFailure[],
  entry: ProviderAttemptFailure,
) {
  log.push(entry);
  // Loud, searchable line for Trigger.dev / worker logs.
  console.error(
    `[provider-fail] ${JSON.stringify({
      provider: entry.provider,
      model: entry.model ?? null,
      endpoint: entry.endpoint ?? null,
      status: entry.status ?? null,
      code: entry.code ?? null,
      message: entry.message.slice(0, 400),
    })}`,
  );
}

function failStructuredCompletion(input: {
  schemaName: string;
  attempts: ProviderAttemptFailure[];
  requestedProvider: StructuredTextProvider;
  cause?: unknown;
}): never {
  const error = new StructuredCompletionError(input);
  logTextProvider("all providers exhausted", {
    schema: input.schemaName,
    requestedProvider: input.requestedProvider,
    attemptCount: input.attempts.length,
    chain: error.message.slice(0, 1500),
  });
  throw error;
}

function coerceForSchema(schemaName: string, value: unknown): unknown {
  if (
    schemaName === "creative_brief" ||
    schemaName === "creative_brief_scaffold"
  ) {
    return normaliseCreativeBrief(value);
  }
  return value;
}

/**
 * Structured JSON completion order:
 * 1. OpenRouter free (`openrouter/free` / OPENROUTER_TEXT_MODEL) — primary
 * 2. OpenRouter Luna (`openai/gpt-5.6-luna` / OPENROUTER_LUNA_MODEL)
 * 3. OpenRouter Qwen (`qwen/qwen3.7-flash`) for `creative_brief` only
 * 4. Google Vertex AI (GOOGLE_API_KEY + GOOGLE_CLOUD_PROJECT) when billed
 * 5. OpenAI direct (optional)
 * 6. Legacy AI Studio GEMINI_API_KEY only if Vertex is not configured
 *
 * Calls that create customer-facing onboarding content can opt into
 * `openrouter_only`: free router first, then Luna (and Qwen for creative briefs),
 * with no silent direct-OpenAI fallback. That makes a missing Trigger.dev
 * OpenRouter secret visible rather than consuming a separate OpenAI account.
 */
export async function completeStructuredJson<T>(input: {
  schema: ZodType<T>;
  schemaName: string;
  system: string;
  user: unknown;
  openAiModel?: string;
  geminiModel?: string;
  openRouterModel?: string;
  fallbackPolicy?: StructuredCompletionFallbackPolicy;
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
  const fallbackPolicy = input.fallbackPolicy ?? "default";
  // Prefer OpenRouter free as the requested primary when configured.
  const requestedProvider: StructuredTextProvider =
    fallbackPolicy === "openrouter_only"
      ? "openrouter"
      : openRouterReady
        ? "openrouter"
        : vertexReady
          ? "google_vertex"
          : env.OPENAI_API_KEY
            ? "openai"
            : "gemini";

  const vertexModel =
    input.geminiModel?.trim() ||
    (input.purpose === "business_profile" ||
    input.schemaName === "business_profile_from_evidence"
      ? env.GEMINI_BUSINESS_PROFILE_MODEL || env.GEMINI_TEXT_MODEL
      : env.GEMINI_TEXT_MODEL);

  const failureLog: ProviderAttemptFailure[] = [];

  if (fallbackPolicy === "openrouter_only" && !openRouterReady) {
    failureLog.push({
      provider: "openrouter",
      message:
        "OpenRouter is required for this customer-facing generation, but OPENROUTER_API_KEY is not configured in this worker.",
    });
    failStructuredCompletion({
      schemaName: input.schemaName,
      attempts: failureLog,
      requestedProvider,
    });
  }

  logTextProvider("starting", {
    schema: input.schemaName,
    requestedProvider,
    openRouterConfigured: openRouterReady,
    vertexConfigured: vertexReady,
    openAiConfigured: Boolean(env.OPENAI_API_KEY),
    studioConfigured: studioReady,
    openRouterPrimary: openRouterReady,
    vertexModel,
    vertexProject: vertexReady
      ? env.GOOGLE_CLOUD_PROJECT?.trim() || process.env.GOOGLE_CLOUD_PROJECT
      : null,
    vertexLocation: vertexReady
      ? env.GOOGLE_CLOUD_LOCATION?.trim() ||
        process.env.GOOGLE_CLOUD_LOCATION ||
        "global"
      : null,
  });

  // Once Gemini/Vertex hits quota, never spend another Gemini attempt (no Studio).
  let skipRemainingGemini = false;

  // 1–2) OpenRouter primary: free router first, then Luna
  if (openRouterReady) {
    const freeModel =
      input.openRouterModel?.trim() ||
      env.OPENROUTER_TEXT_MODEL?.trim() ||
      DEFAULT_OPENROUTER_TEXT_MODEL;
    const lunaModel =
      env.OPENROUTER_LUNA_MODEL?.trim() || DEFAULT_OPENROUTER_LUNA_MODEL;
    const creativeBriefFallbackModel =
      env.OPENROUTER_CREATIVE_BRIEF_FALLBACK_MODEL?.trim() ||
      DEFAULT_OPENROUTER_CREATIVE_BRIEF_FALLBACK_MODEL;
    const openRouterModels = [
      { model: freeModel, label: "OpenRouter free" },
      { model: lunaModel, label: "OpenRouter Luna" },
      ...(input.schemaName === "creative_brief" ||
      input.schemaName === "creative_brief_scaffold"
        ? [{ model: creativeBriefFallbackModel, label: "OpenRouter Qwen" }]
        : []),
    ].filter(
      (candidate, index, candidates) =>
        candidates.findIndex((other) => other.model === candidate.model) === index,
    );

    for (let index = 0; index < openRouterModels.length; index += 1) {
      const { model, label } = openRouterModels[index]!;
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
          priorFailures: failureLog.length,
        });
        return {
          data: result.data,
          provider: "openrouter",
          model: result.model,
          requestedProvider,
          providerAttempted: attempted,
          providerUsed: "openrouter",
          fallbackUsed: attempted.length > 1 || Boolean(lastError),
          fallbackReason: lastError
            ? lastError instanceof Error
              ? lastError.message
              : "Previous provider unavailable"
            : null,
          endpoint: "https://openrouter.ai/api/v1/chat/completions",
          priorFailures: [...failureLog],
        };
      } catch (error) {
        lastError = error;
        const described = describeProviderError(error);
        const hasMoreOpenRouter = index < openRouterModels.length - 1;
        recordAttemptFailure(failureLog, {
          provider: "openrouter",
          model,
          endpoint: "https://openrouter.ai/api/v1/chat/completions",
          status: described.status ?? null,
          code: described.code ?? null,
          message: described.message,
        });
        logTextProvider(
          `${label} FAILED (${model}); ${
            hasMoreOpenRouter
              ? `trying ${openRouterModels[index + 1]!.label}`
              : "trying fallback providers"
          }: ${described.message}`,
          { schema: input.schemaName },
        );
        if (hasMoreOpenRouter) {
          // Always try Luna after free fails (quota, schema, rate limit, etc.)
          continue;
        }
        const canFallback =
          vertexReady ||
          Boolean(env.OPENAI_API_KEY) ||
          (!skipRemainingGemini && studioReady);
        if (!canFallback) {
          failStructuredCompletion({
            schemaName: input.schemaName,
            attempts: failureLog,
            requestedProvider,
            cause: error,
          });
        }
        if (
          !shouldFallbackToOpenRouterText(error) &&
          !shouldFallbackToGemini(error) &&
          !isTransientProviderError(error)
        ) {
          if (!/schema|json|parse|invalid/i.test(described.message)) {
            // Still try remaining providers for hard OpenRouter outages with
            // non-transient wording only if nothing left — otherwise continue.
            if (!canFallback) {
              failStructuredCompletion({
                schemaName: input.schemaName,
                attempts: failureLog,
                requestedProvider,
                cause: error,
              });
            }
          }
        }
      }
    }
  }

  // Customer-facing onboarding creatives deliberately stop here. The caller
  // explicitly selected OpenRouter free → Luna and should never silently use
  // the direct OpenAI billing account if that chain is unavailable.
  if (fallbackPolicy === "openrouter_only") {
    failStructuredCompletion({
      schemaName: input.schemaName,
      attempts: failureLog,
      requestedProvider,
      cause: lastError,
    });
  }

  // 3) Google Vertex AI fallback (when GCP billing is enabled)
  //    Host: aiplatform.googleapis.com — never generativelanguage (AI Studio).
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
        priorFailures: failureLog.length,
      });
      return {
        data: input.schema.parse(coerced),
        provider: "google_vertex",
        model: vertexModel,
        requestedProvider,
        providerAttempted: attempted,
        providerUsed: "google_vertex",
        fallbackUsed: failureLog.length > 0,
        fallbackReason: lastError
          ? lastError instanceof Error
            ? lastError.message
            : "Previous provider unavailable"
          : null,
        endpoint: null,
        priorFailures: [...failureLog],
      };
    } catch (error) {
      lastError = error;
      const described = describeProviderError(error);
      const quota = isGeminiQuotaError(error);
      if (quota) skipRemainingGemini = true;
      recordAttemptFailure(failureLog, {
        provider: "google_vertex",
        model: vertexModel,
        endpoint: described.endpoint ?? null,
        status: described.status ?? null,
        code: described.code ?? null,
        message: described.message,
      });
      logTextProvider(
        quota
          ? `Google Vertex quota/429 — failing over: ${described.message}`
          : `Google Vertex FAILED — failing over: ${described.message}`,
        {
          schema: input.schemaName,
          model: vertexModel,
          mode: described.mode ?? "vertex",
          endpoint: described.endpoint,
          status: described.status,
          code: described.code,
          willTryOpenAI: Boolean(env.OPENAI_API_KEY),
        },
      );
      const canFallback =
        Boolean(env.OPENAI_API_KEY) || (!skipRemainingGemini && studioReady);
      if (!canFallback) {
        failStructuredCompletion({
          schemaName: input.schemaName,
          attempts: failureLog,
          requestedProvider,
          cause: error,
        });
      }
    }
  }

  // 4) OpenAI direct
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
        priorFailures: failureLog.length,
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
        priorFailures: [...failureLog],
      };
    } catch (error) {
      lastError = error;
      const described = describeProviderError(error);
      recordAttemptFailure(failureLog, {
        provider: "openai",
        model: openAiModel,
        endpoint: "https://api.openai.com/v1/responses",
        status: described.status ?? 429,
        code: described.code ?? null,
        message: described.message,
      });
      if (
        !studioReady ||
        skipRemainingGemini ||
        !shouldFallbackToGemini(error)
      ) {
        logTextProvider(`OpenAI FAILED: ${described.message}`, {
          schema: input.schemaName,
          model: openAiModel,
        });
        failStructuredCompletion({
          schemaName: input.schemaName,
          attempts: failureLog,
          requestedProvider,
          cause: error,
        });
      }
      logTextProvider(
        `OpenAI FAILED; falling back to AI Studio: ${described.message}`,
        { schema: input.schemaName },
      );
    }
  }

  // 4) Legacy AI Studio GEMINI_API_KEY only when Vertex is not configured
  //    and we have not already hit a Gemini quota error.
  if (studioReady && !skipRemainingGemini && isGeminiConfigured(env)) {
    attempted.push("gemini");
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
        endpoint:
          lastError instanceof GeminiProviderError ? lastError.endpoint : null,
        priorFailures: [...failureLog],
      };
    } catch (error) {
      lastError = error;
      const described = describeProviderError(error);
      recordAttemptFailure(failureLog, {
        provider: "gemini",
        model: vertexModel,
        endpoint: described.endpoint ?? null,
        status: described.status ?? null,
        code: described.code ?? null,
        message: described.message,
      });
      if (isGeminiQuotaError(error)) {
        skipRemainingGemini = true;
        logTextProvider("AI Studio Gemini quota/429 — not retrying Gemini", {
          schema: input.schemaName,
          model: vertexModel,
          endpoint: described.endpoint,
          status: described.status,
        });
      }
      failStructuredCompletion({
        schemaName: input.schemaName,
        attempts: failureLog,
        requestedProvider,
        cause: error,
      });
    }
  }

  failStructuredCompletion({
    schemaName: input.schemaName,
    attempts:
      failureLog.length > 0
        ? failureLog
        : [
            {
              provider: requestedProvider,
              message:
                "No text provider is configured. Set GOOGLE_API_KEY + GOOGLE_CLOUD_PROJECT (Vertex), OPENROUTER_API_KEY, or OPENAI_API_KEY.",
            },
          ],
    requestedProvider,
    cause: lastError,
  });
}

function isTransientProviderError(error: unknown): boolean {
  return shouldFallbackToGemini(error) || shouldFallbackToOpenRouterText(error);
}
