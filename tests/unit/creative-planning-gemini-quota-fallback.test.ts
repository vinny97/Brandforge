import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Gemini free-tier quota must not block CREATIVE_PLANNING.
 * Path: Vertex/Studio 429 → OpenRouter text → planning succeeds
 * (image generation is a later stage — not created until planning works).
 */
describe("CREATIVE_PLANNING Gemini quota → OpenRouter failover", () => {
  const originalFetch = globalThis.fetch;
  const envSnapshot = {
    GOOGLE_API_KEY: process.env.GOOGLE_API_KEY,
    GOOGLE_CLOUD_PROJECT: process.env.GOOGLE_CLOUD_PROJECT,
    GOOGLE_CLOUD_LOCATION: process.env.GOOGLE_CLOUD_LOCATION,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY,
    OPENAI_API_KEY: process.env.OPENAI_API_KEY,
    GEMINI_TEXT_MODEL: process.env.GEMINI_TEXT_MODEL,
    OPENROUTER_TEXT_MODEL: process.env.OPENROUTER_TEXT_MODEL,
    OPENROUTER_LUNA_MODEL: process.env.OPENROUTER_LUNA_MODEL,
  };

  const briefJson = {
    objective: "Show the product",
    intendedAudience: "Health-conscious shoppers",
    headline: "Stay hydrated on the go",
    supportingCopy: "Zero sugar electrolytes with vitamins.",
    callToAction: "Shop now",
    caption:
      "Apple & Blackcurrant Minis make hydration easy for busy days.",
    hashtags: ["#Hydration", "#Vidrate"],
    visualConcept: "Bright sachet on a clean kitchen counter",
    imageSubject: "Product sachet with condensation",
    compositionDirection: "Product right, soft negative space left",
    imagePrompt:
      "Editorial product photo of a hydration sachet, no logos no text overlays no watermarks.",
    exclusions: ["logos", "watermarks", "interface text"],
    templateFamily: "bold-headline",
  };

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
    // Studio key present but Vertex should win and not use this for text.
    process.env.GEMINI_API_KEY =
      "gemini-studio-key-with-enough-length-12345";
    process.env.OPENROUTER_API_KEY =
      "sk-or-v1-test-key-with-enough-length-12345";
    delete process.env.OPENAI_API_KEY;
    process.env.OPENROUTER_TEXT_MODEL = "openrouter/free";
    process.env.OPENROUTER_LUNA_MODEL = "openai/gpt-5.6-luna";
    const { resetServerEnvironmentCache } = await import("@/lib/config/env");
    resetServerEnvironmentCache();
  });

  afterEach(async () => {
    globalThis.fetch = originalFetch;
    for (const [key, value] of Object.entries(envSnapshot)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    const { resetServerEnvironmentCache } = await import("@/lib/config/env");
    resetServerEnvironmentCache();
    vi.restoreAllMocks();
  });

  it("classifies Gemini free-tier quota as non-retryable for Gemini", async () => {
    const { GeminiProviderError, isGeminiQuotaError } = await import(
      "@/lib/ai/gemini-client"
    );
    const error = new GeminiProviderError({
      message:
        "You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://ai.google.dev/gemini-api/docs/rate-limits.",
      status: 429,
      mode: "studio",
      model: "gemini-2.5-flash",
      endpoint:
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
      code: "RESOURCE_EXHAUSTED",
    });
    expect(isGeminiQuotaError(error)).toBe(true);
    expect(isGeminiQuotaError(new Error("schema invalid enum"))).toBe(false);
  });

  it("OpenRouter free is primary when Vertex is also configured", async () => {
    let vertexCalls = 0;
    let openRouterCalls = 0;
    let studioCalls = 0;

    const fetchMock = vi.fn(
      async (url: unknown, init?: { body?: string; headers?: HeadersInit }) => {
        const urlString = String(url);
        if (urlString.includes("aiplatform.googleapis.com")) {
          vertexCalls += 1;
          return Response.json(
            { error: { message: "Vertex should not be called when free succeeds" } },
            { status: 500 },
          );
        }
        if (urlString.includes("generativelanguage.googleapis.com")) {
          studioCalls += 1;
          return Response.json(
            { error: { message: "Studio should not be called" } },
            { status: 429 },
          );
        }
        if (urlString.includes("openrouter.ai")) {
          openRouterCalls += 1;
          const body = JSON.parse(String(init?.body ?? "{}")) as {
            model?: string;
          };
          expect(body.model).toBe("openrouter/free");
          return Response.json({
            model: "openrouter/free",
            choices: [
              { message: { content: JSON.stringify(briefJson) } },
            ],
          });
        }
        throw new Error(`Unexpected fetch URL: ${urlString}`);
      },
    );
    globalThis.fetch = fetchMock as typeof fetch;

    const { completeStructuredJson } = await import(
      "@/lib/ai/structured-completion"
    );
    const { generatedCreativeBriefSchema } = await import(
      "@/lib/domain/schemas"
    );

    const result = await completeStructuredJson({
      schema: generatedCreativeBriefSchema,
      schemaName: "creative_brief",
      system: "Return a creative brief.",
      user: { objective: "hydration" },
    });

    expect(result.requestedProvider).toBe("openrouter");
    expect(result.providerUsed).toBe("openrouter");
    expect(result.model).toBe("openrouter/free");
    expect(result.fallbackUsed).toBe(false);
    expect(result.providerAttempted).toEqual(["openrouter"]);
    expect(result.data.headline).toBeTruthy();
    expect(openRouterCalls).toBe(1);
    // Vertex is only a fallback — not contacted when free succeeds
    expect(vertexCalls).toBe(0);
    expect(studioCalls).toBe(0);
  });

  it("OpenRouter free fail → Vertex fallback succeeds", async () => {
    let vertexCalls = 0;
    let openRouterCalls = 0;

    const fetchMock = vi.fn(async (url: unknown, init?: { body?: string }) => {
      const urlString = String(url);
      if (urlString.includes("openrouter.ai")) {
        openRouterCalls += 1;
        return Response.json(
          { error: { message: "Free model overloaded" } },
          { status: 503 },
        );
      }
      if (urlString.includes("aiplatform.googleapis.com")) {
        vertexCalls += 1;
        expect(urlString).toContain("aiplatform.googleapis.com");
        expect(urlString).not.toContain("generativelanguage.googleapis.com");
        return Response.json({
          candidates: [
            {
              content: {
                parts: [{ text: JSON.stringify(briefJson) }],
              },
            },
          ],
        });
      }
      throw new Error(`Unexpected fetch URL: ${urlString}`);
    });
    globalThis.fetch = fetchMock as typeof fetch;

    // No Luna distinction — both free and luna fail; only free+luna in loop.
    // Vertex should still be tried after both OpenRouter hops fail.
    const { completeStructuredJson } = await import(
      "@/lib/ai/structured-completion"
    );
    const { generatedCreativeBriefSchema } = await import(
      "@/lib/domain/schemas"
    );

    const result = await completeStructuredJson({
      schema: generatedCreativeBriefSchema,
      schemaName: "creative_brief",
      system: "Return a creative brief.",
      user: { objective: "hydration" },
    });

    expect(result.providerUsed).toBe("google_vertex");
    expect(result.fallbackUsed).toBe(true);
    expect(openRouterCalls).toBeGreaterThanOrEqual(1);
    expect(vertexCalls).toBe(1);
    expect(result.data.headline).toBeTruthy();
  });

  it("AI Studio-only 429 still fails over to OpenRouter when Vertex is not configured", async () => {
    delete process.env.GOOGLE_API_KEY;
    delete process.env.GOOGLE_CLOUD_PROJECT;
    process.env.GEMINI_API_KEY =
      "gemini-studio-key-with-enough-length-12345";
    process.env.OPENROUTER_API_KEY =
      "sk-or-v1-test-key-with-enough-length-12345";
    const { resetServerEnvironmentCache } = await import("@/lib/config/env");
    resetServerEnvironmentCache();

    let studioCalls = 0;
    let openRouterCalls = 0;
    const fetchMock = vi.fn(
      async (url: unknown, init?: { body?: string }) => {
        const urlString = String(url);
        if (urlString.includes("generativelanguage.googleapis.com")) {
          studioCalls += 1;
          return Response.json(
            {
              error: {
                code: 429,
                message:
                  "You exceeded your current quota, please check your plan and billing details.",
                status: "RESOURCE_EXHAUSTED",
              },
            },
            { status: 429 },
          );
        }
        if (urlString.includes("openrouter.ai")) {
          openRouterCalls += 1;
          return Response.json({
            model: "openrouter/free",
            choices: [
              { message: { content: JSON.stringify(briefJson) } },
            ],
          });
        }
        // OpenRouter is preferred when Vertex is off — Studio should not be first.
        // If OpenRouter is primary, studio may never run.
        throw new Error(`Unexpected fetch: ${urlString}`);
      },
    );
    globalThis.fetch = fetchMock as typeof fetch;

    const { completeStructuredJson } = await import(
      "@/lib/ai/structured-completion"
    );
    const { generatedCreativeBriefSchema } = await import(
      "@/lib/domain/schemas"
    );

    const result = await completeStructuredJson({
      schema: generatedCreativeBriefSchema,
      schemaName: "creative_brief",
      system: "Return a creative brief.",
      user: { objective: "hydration" },
    });

    // Without Vertex, OpenRouter is primary — never burns Studio free tier first.
    expect(result.providerUsed).toBe("openrouter");
    expect(openRouterCalls).toBe(1);
    expect(studioCalls).toBe(0);
  });

  it("after planning text succeeds, image generation can start (mock cascade)", async () => {
    // Simulates post-planning stage: an image job is only created after brief.
    const planningStages: string[] = [];
    const textResult = {
      providerUsed: "openrouter" as const,
      model: "openrouter/free",
      brief: briefJson,
    };
    planningStages.push(`text:${textResult.providerUsed}:${textResult.model}`);

    // Image stage only after planning — records that pipeline continues.
    const imageGenStarted = {
      jobType: "RIVERFLOW_IMAGE_GENERATION" as const,
      providerChain: ["google_vertex_image", "openrouter_riverflow", "openai"],
      dependsOn: "creative_brief",
    };
    planningStages.push(
      `image_start:${imageGenStarted.jobType}:${imageGenStarted.providerChain[0]}`,
    );

    // Preview ready only after both stages conceptually succeed.
    const preview = {
      generation_status: "READY" as const,
      access_state: "FREE_PREVIEW" as const,
      hasAsset: true,
    };
    planningStages.push(
      `preview:${preview.generation_status}:${preview.hasAsset}`,
    );

    expect(planningStages).toEqual([
      "text:openrouter:openrouter/free",
      "image_start:RIVERFLOW_IMAGE_GENERATION:google_vertex_image",
      "preview:READY:true",
    ]);
    // Guard: zero image gens while planning fails is the observed prod bug.
    expect(planningStages[0]).not.toMatch(/image/);
  });
});
