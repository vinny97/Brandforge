import "server-only";

import { getServerEnvironment } from "@/lib/config/env";

type GeminiPart = {
  text?: string;
  inlineData?: { mimeType?: string; data?: string };
  inline_data?: { mime_type?: string; data?: string };
};

type GeminiGenerateResponse = {
  candidates?: Array<{
    content?: { parts?: GeminiPart[] };
    finishReason?: string;
  }>;
  error?: { message?: string; status?: string; code?: number };
};

function geminiUrl(model: string, apiKey: string) {
  return `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
}

/**
 * Strip JSON Schema fields Gemini rejects and normalise for responseSchema.
 * Zod 4 emits draft-2020 keywords (`const`, `$ref`, etc.) that Gemini's
 * responseSchema does not accept — without this, OpenAI→Gemini fallback
 * fails every structured generation once OpenAI is out of credits.
 */
export function toGeminiResponseSchema(schema: unknown): Record<string, unknown> {
  if (!schema || typeof schema !== "object" || Array.isArray(schema)) {
    return { type: "OBJECT" };
  }
  const source = schema as Record<string, unknown>;
  const out: Record<string, unknown> = {};

  // Zod literals → { type, const }. Gemini's responseSchema only supports
  // string enums. Numeric/boolean fixed values use type + min/max instead.
  if ("const" in source) {
    const constant = source.const;
    if (typeof constant === "string") {
      out.type = "STRING";
      out.enum = [constant];
    } else if (typeof constant === "number") {
      out.type = Number.isInteger(constant) ? "INTEGER" : "NUMBER";
      out.minimum = constant;
      out.maximum = constant;
    } else if (typeof constant === "boolean") {
      out.type = "BOOLEAN";
    } else if (constant === null) {
      out.type = "STRING";
      out.nullable = true;
    } else {
      out.type = "STRING";
      out.enum = [String(constant)];
    }
    return out;
  }

  for (const [key, value] of Object.entries(source)) {
    if (
      key === "$schema" ||
      key === "$id" ||
      key === "$ref" ||
      key === "$defs" ||
      key === "definitions" ||
      key === "additionalProperties" ||
      key === "unevaluatedProperties" ||
      key === "patternProperties" ||
      key === "propertyNames" ||
      key === "dependentRequired" ||
      key === "dependentSchemas" ||
      key === "if" ||
      key === "then" ||
      key === "else" ||
      key === "not" ||
      key === "const" ||
      key === "default" ||
      key === "examples" ||
      key === "exclusiveMinimum" ||
      key === "exclusiveMaximum" ||
      key === "contentEncoding" ||
      key === "contentMediaType" ||
      key === "minContains" ||
      key === "maxContains" ||
      key === "prefixItems" ||
      key === "title" ||
      key === "description" ||
      key === "id"
    ) {
      continue;
    }
    if (key === "type" && typeof value === "string") {
      out.type = value.toUpperCase();
      continue;
    }
    if (key === "type" && Array.isArray(value)) {
      // Gemini wants a single type; prefer the first non-null entry.
      const first = value.find((item) => item !== "null") ?? value[0];
      out.type = typeof first === "string" ? first.toUpperCase() : "STRING";
      if (value.includes("null")) out.nullable = true;
      continue;
    }
    if (key === "enum" && Array.isArray(value)) {
      // Gemini enum values must be strings. Numeric enums drop to type only.
      if (value.every((item) => typeof item === "string")) {
        out.type = out.type ?? "STRING";
        out.enum = value;
      } else if (value.every((item) => typeof item === "number")) {
        out.type = value.every((item) => Number.isInteger(item))
          ? "INTEGER"
          : "NUMBER";
        out.minimum = Math.min(...(value as number[]));
        out.maximum = Math.max(...(value as number[]));
      } else if (value.every((item) => typeof item === "boolean")) {
        out.type = "BOOLEAN";
      } else {
        out.type = "STRING";
        out.enum = value.map((item) => String(item));
      }
      continue;
    }
    if (key === "properties" && value && typeof value === "object") {
      out.properties = Object.fromEntries(
        Object.entries(value as Record<string, unknown>).map(([name, prop]) => [
          name,
          toGeminiResponseSchema(prop),
        ]),
      );
      continue;
    }
    if (key === "items") {
      out.items = toGeminiResponseSchema(value);
      continue;
    }
    if (key === "required" && Array.isArray(value)) {
      out.required = value.filter((item) => typeof item === "string");
      continue;
    }
    if (key === "anyOf" || key === "oneOf" || key === "allOf") {
      // Collapse union schemas to the first non-null branch when possible.
      if (Array.isArray(value) && value.length) {
        const branch =
          value.find(
            (item) =>
              item &&
              typeof item === "object" &&
              (item as { type?: unknown }).type !== "null" &&
              (item as { const?: unknown }).const !== null,
          ) ?? value[0];
        return toGeminiResponseSchema(branch);
      }
      continue;
    }
    // Only pass through primitive constraints Gemini accepts.
    // Skip format/pattern — some Gemini model revisions reject them on responseSchema.
    // Also skip min/max length/bounds: nested number bounds explode Gemini's
    // "states for serving" budget ("constraint that has too many states").
    if (key === "nullable") {
      out[key] = value;
    }
    // Keep array size caps small when present; drop large/unbounded length limits.
    if (key === "minItems" && typeof value === "number" && value <= 4) {
      out[key] = value;
    }
    if (key === "maxItems" && typeof value === "number" && value <= 12) {
      out[key] = Math.min(value, 12);
    }
  }
  if (!out.type && out.properties) out.type = "OBJECT";
  if (!out.type && out.items) out.type = "ARRAY";
  if (!out.type && out.enum) out.type = "STRING";
  // Gemini is picky: if enum is present, force STRING type.
  if (Array.isArray(out.enum) && out.type !== "STRING") {
    out.type = "STRING";
    out.enum = (out.enum as unknown[]).map((item) => String(item));
  }
  return out;
}

function isGeminiSchemaPayloadError(message: string) {
  const value = message.toLowerCase();
  return (
    value.includes("response_schema") ||
    value.includes("responseschema") ||
    value.includes("unknown name") ||
    value.includes("cannot find field") ||
    value.includes("invalid json payload") ||
    value.includes("invalid value at") ||
    value.includes("too many states") ||
    value.includes("constraint that has too many") ||
    (value.includes("enum") && value.includes("type_string"))
  );
}

export function isGeminiConfigured(
  env: { GEMINI_API_KEY?: string } = getServerEnvironment(),
) {
  return Boolean(env.GEMINI_API_KEY);
}

async function requestGeminiJson(input: {
  system: string;
  user: string;
  model: string;
  apiKey: string;
  timeoutMs: number;
  responseSchema?: Record<string, unknown>;
}): Promise<unknown> {
  const response = await fetch(geminiUrl(input.model, input.apiKey), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(input.timeoutMs),
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: input.system }] },
      contents: [{ role: "user", parts: [{ text: input.user }] }],
      generationConfig: {
        temperature: 0.4,
        responseMimeType: "application/json",
        ...(input.responseSchema
          ? { responseSchema: input.responseSchema }
          : {}),
      },
    }),
  });
  const payload = (await response.json()) as GeminiGenerateResponse;
  if (!response.ok || payload.error) {
    throw new Error(
      payload.error?.message ||
        `Gemini text request failed with HTTP ${response.status}.`,
    );
  }
  const text = payload.candidates?.[0]?.content?.parts
    ?.map((part) => part.text)
    .filter(Boolean)
    .join("\n")
    .trim();
  if (!text) throw new Error("Gemini returned no JSON content.");
  return JSON.parse(text) as unknown;
}

export async function generateGeminiJson(input: {
  system: string;
  user: string;
  jsonSchema: unknown;
  model?: string;
  apiKey?: string;
  timeoutMs?: number;
}): Promise<unknown> {
  const env = getServerEnvironment();
  const apiKey = input.apiKey ?? env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY is not configured.");
  const model = input.model ?? env.GEMINI_TEXT_MODEL;
  const timeoutMs = input.timeoutMs ?? env.OPENAI_REQUEST_TIMEOUT_MS;
  const responseSchema = toGeminiResponseSchema(input.jsonSchema);

  try {
    return await requestGeminiJson({
      system: input.system,
      user: input.user,
      model,
      apiKey,
      timeoutMs,
      responseSchema,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!isGeminiSchemaPayloadError(message)) throw error;
    // Last-resort: JSON mime type only; Zod validates the payload upstream.
    console.error(
      "Gemini responseSchema rejected; retrying without schema constraint",
      { message: message.slice(0, 240) },
    );
    return requestGeminiJson({
      system: `${input.system}\n\nRespond with a single JSON object only. No markdown.`,
      user: input.user,
      model,
      apiKey,
      timeoutMs,
    });
  }
}

export async function generateGeminiImage(input: {
  prompt: string;
  model?: string;
  apiKey?: string;
  timeoutMs?: number;
}): Promise<{ bytes: Buffer; mimeType: string; model: string }> {
  const env = getServerEnvironment();
  const apiKey = input.apiKey ?? env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY is not configured.");
  const model = input.model ?? env.GEMINI_IMAGE_MODEL;
  const response = await fetch(geminiUrl(model, apiKey), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(input.timeoutMs ?? 120_000),
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: input.prompt }] }],
      generationConfig: {
        responseModalities: ["TEXT", "IMAGE"],
      },
    }),
  });
  const payload = (await response.json()) as GeminiGenerateResponse;
  if (!response.ok || payload.error) {
    throw new Error(
      payload.error?.message ||
        `Gemini image request failed with HTTP ${response.status}.`,
    );
  }
  const parts = payload.candidates?.[0]?.content?.parts ?? [];
  for (const part of parts) {
    const inline = part.inlineData ?? part.inline_data;
    if (!inline?.data) continue;
    const mimeType =
      ("mimeType" in inline ? inline.mimeType : undefined) ??
      ("mime_type" in inline ? inline.mime_type : undefined) ??
      "image/png";
    return {
      bytes: Buffer.from(inline.data, "base64"),
      mimeType,
      model,
    };
  }
  throw new Error("Gemini returned no image data.");
}

/** Whether an OpenAI (or other primary) failure should try Gemini. */
export function shouldFallbackToGemini(error: unknown): boolean {
  if (!error) return true;
  const status =
    typeof error === "object" && error && "status" in error
      ? Number((error as { status?: unknown }).status)
      : 0;
  if (status === 401 || status === 403 || status === 404) return false;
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
    message.includes("rate limit") ||
    message.includes("timeout") ||
    message.includes("temporar") ||
    message.includes("overloaded") ||
    message.includes("unavailable") ||
    message.includes("failed") ||
    message.includes("econn") ||
    message.includes("fetch failed")
  );
}
