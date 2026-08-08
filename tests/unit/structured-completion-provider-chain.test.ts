import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("structured completion provider failure chain", () => {
  const originalFetch = globalThis.fetch;
  const envSnapshot = { ...process.env };

  beforeEach(async () => {
    vi.resetModules();
    process.env.NEXT_PUBLIC_SUPABASE_URL =
      process.env.NEXT_PUBLIC_SUPABASE_URL || "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY =
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      "anon-key-with-enough-length-12345";
    process.env.SUPABASE_SERVICE_ROLE_KEY =
      process.env.SUPABASE_SERVICE_ROLE_KEY ||
      "service-role-key-with-enough-length-12345";
    process.env.GOOGLE_API_KEY =
      "google-api-key-with-enough-length-1234567890";
    process.env.GOOGLE_CLOUD_PROJECT = "brandforge-test";
    process.env.GOOGLE_CLOUD_LOCATION = "global";
    process.env.GEMINI_TEXT_MODEL = "gemini-2.5-flash";
    process.env.OPENROUTER_API_KEY =
      "sk-or-v1-test-key-with-enough-length-12345";
    process.env.OPENAI_API_KEY = "sk-test-openai-key-with-enough-length";
    delete process.env.GEMINI_API_KEY;
    const { resetServerEnvironmentCache } = await import("@/lib/config/env");
    resetServerEnvironmentCache();
  });

  afterEach(async () => {
    globalThis.fetch = originalFetch;
    for (const key of Object.keys(process.env)) {
      if (!(key in envSnapshot)) delete process.env[key];
    }
    Object.assign(process.env, envSnapshot);
    const { resetServerEnvironmentCache } = await import("@/lib/config/env");
    resetServerEnvironmentCache();
    vi.restoreAllMocks();
  });

  it("surfaces full chain with OpenRouter first then Vertex when all fail", async () => {
    // No OpenAI — chain: openrouter free → luna → vertex
    delete process.env.OPENAI_API_KEY;
    const { resetServerEnvironmentCache } = await import("@/lib/config/env");
    resetServerEnvironmentCache();

    const fetchMock = vi.fn(async (url: unknown) => {
      const urlString = String(url);
      if (urlString.includes("openrouter.ai")) {
        return Response.json(
          { error: { message: "OpenRouter insufficient credits" } },
          { status: 402 },
        );
      }
      if (urlString.includes("aiplatform.googleapis.com")) {
        return Response.json(
          {
            error: {
              code: 403,
              message:
                "Permission denied on resource project brandforge-test (Vertex AI API not enabled).",
              status: "PERMISSION_DENIED",
            },
          },
          { status: 403 },
        );
      }
      throw new Error(`unexpected url ${urlString}`);
    });
    globalThis.fetch = fetchMock as typeof fetch;

    const { completeStructuredJson, StructuredCompletionError } = await import(
      "@/lib/ai/structured-completion"
    );
    const { z } = await import("zod");
    const schema = z.object({ headline: z.string() });

    let caught: unknown;
    try {
      await completeStructuredJson({
        schema,
        schemaName: "creative_brief",
        system: "test",
        user: { x: 1 },
      });
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(StructuredCompletionError);
    const err = caught as InstanceType<typeof StructuredCompletionError>;
    expect(err.requestedProvider).toBe("openrouter");
    expect(err.message).toContain("openrouter");
    expect(err.message).toContain("google_vertex");
    expect(err.message).toContain("aiplatform.googleapis.com");
    expect(err.message).toMatch(/Permission denied|PERMISSION_DENIED|403/i);
    expect(err.attempts.length).toBeGreaterThanOrEqual(2);
    expect(err.attempts[0]?.provider).toBe("openrouter");
    const vertexAttempt = err.attempts.find((a) => a.provider === "google_vertex");
    expect(vertexAttempt?.endpoint).toContain("aiplatform.googleapis.com");
  });
});
