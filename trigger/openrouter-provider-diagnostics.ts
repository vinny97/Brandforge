import { logger, task } from "@trigger.dev/sdk";

type ProbeResult = {
  name: string;
  status: number;
  ok: boolean;
  model: string | null;
  error: { message: string | null; code: string | number | null } | null;
  usage: unknown;
};

const endpoint = "https://openrouter.ai/api/v1/chat/completions";
const jsonSchema = {
  type: "object",
  properties: { ok: { type: "boolean" } },
  required: ["ok"],
  additionalProperties: false,
};

/**
 * One-off production diagnostic. It sends six tightly capped text requests to
 * separate model/routing/structured-output behavior from the creative pipeline.
 * It never reads or writes BrandForge data and never generates an image.
 */
export const openrouterProviderDiagnostics = task({
  id: "openrouter-provider-diagnostics",
  retry: { maxAttempts: 1 },
  run: async (): Promise<ProbeResult[]> => {
    const apiKey = process.env.OPENROUTER_API_KEY?.trim();
    if (!apiKey) throw new Error("OPENROUTER_API_KEY is not configured.");

    const probes = [
      {
        name: "luna_plain",
        model: "openai/gpt-5.6-luna",
        provider: { order: ["openai"], allow_fallbacks: false },
      },
      {
        name: "luna_json_object",
        model: "openai/gpt-5.6-luna",
        provider: { order: ["openai"], allow_fallbacks: false },
        response_format: { type: "json_object" },
      },
      {
        name: "luna_json_schema",
        model: "openai/gpt-5.6-luna",
        provider: { order: ["openai"], allow_fallbacks: false },
        response_format: {
          type: "json_schema",
          json_schema: { name: "smoke", strict: false, schema: jsonSchema },
        },
      },
      { name: "qwen_plain", model: "qwen/qwen3.7-flash" },
      {
        name: "qwen_json_object",
        model: "qwen/qwen3.7-flash",
        response_format: { type: "json_object" },
      },
      {
        name: "qwen_json_schema",
        model: "qwen/qwen3.7-flash",
        response_format: {
          type: "json_schema",
          json_schema: { name: "smoke", strict: false, schema: jsonSchema },
        },
      },
    ];
    const prompt = `Reply with exactly ${JSON.stringify({ ok: true })}.`;
    const results: ProbeResult[] = [];

    for (const probe of probes) {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "X-Title": "BrandForge provider diagnostic",
        },
        body: JSON.stringify({
          model: probe.model,
          messages: [{ role: "user", content: prompt }],
          temperature: 0,
          max_tokens: 20,
          ...("provider" in probe ? { provider: probe.provider } : {}),
          ...("response_format" in probe
            ? { response_format: probe.response_format }
            : {}),
        }),
      });
      const payload = (await response.json()) as {
        model?: string;
        usage?: unknown;
        error?: { message?: string; code?: string | number };
      };
      results.push({
        name: probe.name,
        status: response.status,
        ok: response.ok,
        model: payload.model ?? null,
        error: payload.error
          ? {
              message: payload.error.message ?? null,
              code: payload.error.code ?? null,
            }
          : null,
        usage: payload.usage ?? null,
      });
    }

    logger.info("OpenRouter provider diagnostics complete", { results });
    return results;
  },
});
