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

function geminiStudioUrl(model: string, apiKey: string) {
  return `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
}

/**
 * Vertex AI Gemini generateContent endpoint.
 * location=global → https://aiplatform.googleapis.com/...
 * regional → https://{location}-aiplatform.googleapis.com/...
 */
export function vertexGeminiUrl(input: {
  project: string;
  location: string;
  model: string;
}) {
  const location = input.location.trim() || "global";
  const host =
    location === "global"
      ? "https://aiplatform.googleapis.com"
      : `https://${location}-aiplatform.googleapis.com`;
  const model = input.model.replace(/^models\//, "").trim();
  return `${host}/v1/projects/${encodeURIComponent(input.project)}/locations/${encodeURIComponent(location)}/publishers/google/models/${encodeURIComponent(model)}:generateContent`;
}

type GoogleTextEnv = {
  GOOGLE_API_KEY?: string;
  GOOGLE_CLOUD_PROJECT?: string;
  GOOGLE_CLOUD_LOCATION?: string;
  GEMINI_API_KEY?: string;
  GEMINI_TEXT_MODEL?: string;
  GEMINI_BUSINESS_PROFILE_MODEL?: string;
};

/** True when Vertex AI text is configured (preferred over AI Studio). */
export function isGoogleVertexConfigured(
  env: GoogleTextEnv = getServerEnvironment(),
) {
  const apiKey =
    env.GOOGLE_API_KEY?.trim() ||
    (typeof process !== "undefined"
      ? process.env.GOOGLE_API_KEY?.trim()
      : undefined);
  const project =
    env.GOOGLE_CLOUD_PROJECT?.trim() ||
    (typeof process !== "undefined"
      ? process.env.GOOGLE_CLOUD_PROJECT?.trim()
      : undefined);
  return Boolean(apiKey && apiKey.length >= 20 && project && project.length >= 2);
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
  env: GoogleTextEnv = getServerEnvironment(),
) {
  if (isGoogleVertexConfigured(env)) return true;
  return Boolean(env.GEMINI_API_KEY?.trim());
}

async function requestGeminiJson(input: {
  system: string;
  user: string;
  model: string;
  apiKey: string;
  timeoutMs: number;
  responseSchema?: Record<string, unknown>;
  mode: "vertex" | "studio";
  project?: string;
  location?: string;
}): Promise<unknown> {
  const body = {
    systemInstruction: { parts: [{ text: input.system }] },
    contents: [{ role: "user", parts: [{ text: input.user }] }],
    generationConfig: {
      temperature: 0.3,
      responseMimeType: "application/json",
      ...(input.responseSchema
        ? { responseSchema: input.responseSchema }
        : {}),
    },
  };

  let url: string;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };

  if (input.mode === "vertex") {
    if (!input.project) throw new Error("GOOGLE_CLOUD_PROJECT is required.");
    url = vertexGeminiUrl({
      project: input.project,
      location: input.location || "global",
      model: input.model,
    });
    headers["x-goog-api-key"] = input.apiKey;
  } else {
    url = geminiStudioUrl(input.model, input.apiKey);
  }

  const response = await fetch(url, {
    method: "POST",
    headers,
    signal: AbortSignal.timeout(input.timeoutMs),
    body: JSON.stringify(body),
  });
  const payload = (await response.json()) as GeminiGenerateResponse;
  if (!response.ok || payload.error) {
    throw new Error(
      payload.error?.message ||
        `Gemini text request failed with HTTP ${response.status} (${input.mode}).`,
    );
  }
  const text = payload.candidates?.[0]?.content?.parts
    ?.map((part) => part.text)
    .filter(Boolean)
    .join("\n")
    .trim();
  if (!text) throw new Error("Gemini returned no JSON content.");
  const fenced = text.match(/^```(?:json)?\s*([\s\S]*?)```$/i);
  return JSON.parse((fenced?.[1] ?? text).trim()) as unknown;
}

export async function generateGeminiJson(input: {
  system: string;
  user: string;
  jsonSchema: unknown;
  model?: string;
  apiKey?: string;
  timeoutMs?: number;
  purpose?: "business_profile" | "general";
}): Promise<unknown> {
  const env = getServerEnvironment();
  const timeoutMs = input.timeoutMs ?? env.OPENAI_REQUEST_TIMEOUT_MS;
  const responseSchema = toGeminiResponseSchema(input.jsonSchema);
  const vertexReady = isGoogleVertexConfigured(env);
  const studioKey = input.apiKey ?? env.GEMINI_API_KEY?.trim();

  const model =
    input.model?.trim() ||
    (input.purpose === "business_profile"
      ? env.GEMINI_BUSINESS_PROFILE_MODEL || env.GEMINI_TEXT_MODEL
      : env.GEMINI_TEXT_MODEL);

  const run = async (withSchema: boolean) => {
    if (vertexReady) {
      const apiKey =
        env.GOOGLE_API_KEY?.trim() ||
        process.env.GOOGLE_API_KEY?.trim() ||
        "";
      const project =
        env.GOOGLE_CLOUD_PROJECT?.trim() ||
        process.env.GOOGLE_CLOUD_PROJECT?.trim() ||
        "";
      return requestGeminiJson({
        system: withSchema
          ? input.system
          : `${input.system}\n\nRespond with a single JSON object only. No markdown.`,
        user: input.user,
        model,
        apiKey,
        project,
        location:
          env.GOOGLE_CLOUD_LOCATION?.trim() ||
          process.env.GOOGLE_CLOUD_LOCATION?.trim() ||
          "global",
        timeoutMs,
        mode: "vertex",
        responseSchema: withSchema ? responseSchema : undefined,
      });
    }
    if (!studioKey) {
      throw new Error(
        "Google text is not configured. Set GOOGLE_API_KEY + GOOGLE_CLOUD_PROJECT (Vertex) or GEMINI_API_KEY (AI Studio).",
      );
    }
    return requestGeminiJson({
      system: withSchema
        ? input.system
        : `${input.system}\n\nRespond with a single JSON object only. No markdown.`,
      user: input.user,
      model,
      apiKey: studioKey,
      timeoutMs,
      mode: "studio",
      responseSchema: withSchema ? responseSchema : undefined,
    });
  };

  try {
    return await run(true);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!isGeminiSchemaPayloadError(message)) throw error;
    console.error(
      "Gemini responseSchema rejected; retrying without schema constraint",
      {
        message: message.slice(0, 240),
        mode: vertexReady ? "vertex" : "studio",
        model,
      },
    );
    return run(false);
  }
}

export async function generateGeminiImage(input: {
  prompt: string;
  model?: string;
  apiKey?: string;
  timeoutMs?: number;
}): Promise<{ bytes: Buffer; mimeType: string; model: string }> {
  const env = getServerEnvironment();
  const apiKey =
    input.apiKey ??
    env.GEMINI_API_KEY?.trim() ??
    env.GOOGLE_API_KEY?.trim();
  if (!apiKey)
    throw new Error(
      "GOOGLE_API_KEY or GEMINI_API_KEY is required for Gemini images.",
    );
  const model = input.model ?? env.GEMINI_IMAGE_MODEL;
  const vertexReady = isGoogleVertexConfigured(env);
  const url = vertexReady
    ? vertexGeminiUrl({
        project:
          env.GOOGLE_CLOUD_PROJECT?.trim() ||
          process.env.GOOGLE_CLOUD_PROJECT?.trim() ||
          "",
        location:
          env.GOOGLE_CLOUD_LOCATION?.trim() ||
          process.env.GOOGLE_CLOUD_LOCATION?.trim() ||
          "global",
        model,
      })
    : geminiStudioUrl(model, apiKey);
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (vertexReady) headers["x-goog-api-key"] = apiKey;

  const response = await fetch(url, {
    method: "POST",
    headers,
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
