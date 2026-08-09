import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";

describe("OpenRouter text primary routing", () => {
  const originalFetch = globalThis.fetch;
  const originalKey = process.env.OPENROUTER_API_KEY;
  const originalOpenAi = process.env.OPENAI_API_KEY;

  beforeEach(async () => {
    vi.resetModules();
    process.env.OPENROUTER_API_KEY =
      "sk-or-v1-test-key-with-enough-length-12345";
    process.env.OPENAI_API_KEY = "sk-test-openai-key-with-enough-length";
    process.env.NEXT_PUBLIC_SUPABASE_URL =
      process.env.NEXT_PUBLIC_SUPABASE_URL || "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY =
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      "anon-key-with-enough-length-12345";
    process.env.SUPABASE_SERVICE_ROLE_KEY =
      process.env.SUPABASE_SERVICE_ROLE_KEY ||
      "service-role-key-with-enough-length-12345";
    const { resetServerEnvironmentCache } = await import("@/lib/config/env");
    resetServerEnvironmentCache();
  });

  afterEach(async () => {
    globalThis.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.OPENROUTER_API_KEY;
    else process.env.OPENROUTER_API_KEY = originalKey;
    if (originalOpenAi === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = originalOpenAi;
    const { resetServerEnvironmentCache } = await import("@/lib/config/env");
    resetServerEnvironmentCache();
    vi.restoreAllMocks();
  });

  it("detects OpenRouter when key is present", async () => {
    const { isOpenRouterTextConfigured } =
      await import("@/lib/ai/openrouter-text-client");
    expect(isOpenRouterTextConfigured()).toBe(true);
  });

  const briefJson = {
    objective: "Show the product",
    intendedAudience: "Marketing teams who plan campaigns",
    headline: "Plan launches faster",
    supportingCopy: "One workspace for campaign planning.",
    callToAction: "See the product",
    caption: "Plan launches faster with a clear workspace for campaign teams.",
    hashtags: ["#CampaignPlanning", "#MarketingTeams"],
    visualConcept: "Clean product UI on a calm brand background",
    imageSubject: "Product interface screenshot",
    compositionDirection: "UI on the right with space for copy",
    imagePrompt:
      "Editorial product screenshot with brand colours and no text overlays logos or watermarks.",
    exclusions: ["logos", "watermarks", "interface text"],
    templateFamily: "bold-headline",
  };

  it("calls OpenRouter free before OpenAI for structured completion", async () => {
    const fetchMock = vi.fn(async () =>
      Response.json({
        model: "openrouter/free",
        choices: [{ message: { content: JSON.stringify(briefJson) } }],
      }),
    );
    globalThis.fetch = fetchMock as typeof fetch;

    const { completeStructuredJson } =
      await import("@/lib/ai/structured-completion");
    const { generatedCreativeBriefSchema } =
      await import("@/lib/domain/schemas");

    const result = await completeStructuredJson({
      schema: generatedCreativeBriefSchema,
      schemaName: "creative_brief",
      system: "Return a creative brief.",
      user: { objective: "demo" },
    });

    expect(result.providerUsed).toBe("openrouter");
    expect(fetchMock).toHaveBeenCalled();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rawCall = fetchMock.mock.calls[0] as any;
    const body = JSON.parse(String(rawCall?.[1]?.body ?? "{}"));
    expect(body.model).toBe("openrouter/free");
  });

  it("falls back from openrouter/free to Luna when free fails", async () => {
    let call = 0;
    const fetchMock = vi.fn(async (_url: unknown, init?: { body?: string }) => {
      call += 1;
      const body = JSON.parse(String(init?.body ?? "{}")) as { model?: string };
      if (call === 1) {
        expect(body.model).toBe("openrouter/free");
        return Response.json(
          { error: { message: "Free model overloaded" } },
          { status: 503 },
        );
      }
      expect(body.model).toBe("openai/gpt-5.6-luna");
      return Response.json({
        model: "openai/gpt-5.6-luna",
        choices: [{ message: { content: JSON.stringify(briefJson) } }],
      });
    });
    globalThis.fetch = fetchMock as typeof fetch;

    const { completeStructuredJson } =
      await import("@/lib/ai/structured-completion");
    const { generatedCreativeBriefSchema } =
      await import("@/lib/domain/schemas");

    const result = await completeStructuredJson({
      schema: generatedCreativeBriefSchema,
      schemaName: "creative_brief",
      system: "Return a creative brief.",
      user: { objective: "demo" },
    });

    expect(result.providerUsed).toBe("openrouter");
    expect(result.model).toContain("luna");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does not fall through to direct OpenAI for an OpenRouter-only call", async () => {
    const fetchMock = vi.fn(async () =>
      Response.json(
        { error: { message: "Both OpenRouter models are unavailable" } },
        { status: 503 },
      ),
    );
    globalThis.fetch = fetchMock as typeof fetch;

    const { completeStructuredJson, StructuredCompletionError } =
      await import("@/lib/ai/structured-completion");
    const { generatedCreativeBriefSchema } =
      await import("@/lib/domain/schemas");

    await expect(
      completeStructuredJson({
        schema: generatedCreativeBriefSchema,
        schemaName: "creative_brief",
        system: "Return a creative brief.",
        user: { objective: "demo" },
        fallbackPolicy: "openrouter_only",
      }),
    ).rejects.toBeInstanceOf(StructuredCompletionError);

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
