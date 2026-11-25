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

  const scaffoldJson = {
    headline: briefJson.headline,
    supportingCopy: briefJson.supportingCopy,
    callToAction: briefJson.callToAction,
    caption: briefJson.caption,
    hashtags: briefJson.hashtags,
    visualConcept: briefJson.visualConcept,
    imagePrompt: briefJson.imagePrompt,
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
      const body = JSON.parse(String(init?.body ?? "{}")) as {
        model?: string;
        provider?: unknown;
        response_format?: unknown;
      };
      if (call === 1) {
        expect(body.model).toBe("openrouter/free");
        return Response.json(
          { error: { message: "Free model overloaded" } },
          { status: 503 },
        );
      }
      expect(body.model).toBe("openai/gpt-5.6-luna");
      expect(body.provider).toEqual({
        order: ["openai"],
        allow_fallbacks: false,
      });
      expect(body.response_format).toBeUndefined();
      expect(
        String(
          (body as { messages?: Array<{ content?: string }> }).messages?.[0]
            ?.content,
        ),
      ).toContain("Use this JSON Schema exactly");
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

  it("uses Qwen for a creative brief when free and Luna both fail", async () => {
    let call = 0;
    const fetchMock = vi.fn(async (_url: unknown, init?: { body?: string }) => {
      call += 1;
      const body = JSON.parse(String(init?.body ?? "{}")) as {
        model?: string;
        provider?: unknown;
        response_format?: unknown;
      };
      if (call < 3) {
        return Response.json(
          { error: { message: "Provider temporarily unavailable" } },
          { status: 503 },
        );
      }
      expect(body.model).toBe("qwen/qwen3.7-flash");
      expect(body.provider).toBeUndefined();
      expect(body.response_format).toBeUndefined();
      return Response.json({
        model: "qwen/qwen3.7-flash",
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
      fallbackPolicy: "openrouter_only",
    });

    expect(result.model).toBe("qwen/qwen3.7-flash");
    expect(fetchMock).toHaveBeenCalledTimes(3);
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

    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("uses the smaller creative-brief scaffold without a provider response format", async () => {
    const fetchMock = vi.fn(async (_url: unknown, init?: { body?: string }) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as {
        response_format?: unknown;
        messages?: Array<{ content?: string }>;
      };
      expect(body.response_format).toBeUndefined();
      expect(String(body.messages?.[0]?.content)).toContain(
        "creative_brief_scaffold",
      );
      return Response.json({
        model: "openrouter/free",
        choices: [{ message: { content: JSON.stringify(scaffoldJson) } }],
      });
    });
    globalThis.fetch = fetchMock as typeof fetch;

    const { completeStructuredJson } =
      await import("@/lib/ai/structured-completion");
    const { z } = await import("zod");
    const result = await completeStructuredJson({
      schema: z.object({ headline: z.string(), imagePrompt: z.string() }),
      schemaName: "creative_brief_scaffold",
      system: "Return a creative brief scaffold.",
      user: { objective: "demo" },
      fallbackPolicy: "openrouter_only",
    });

    expect(result.data.headline).toBe(briefJson.headline);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("keeps the derived image subject within the production brief limit", async () => {
    const fetchMock = vi.fn(async () =>
      Response.json({
        model: "openrouter/free",
        choices: [
          {
            message: {
              content: JSON.stringify({
                ...scaffoldJson,
                visualConcept: "A".repeat(600),
              }),
            },
          },
        ],
      }),
    );
    globalThis.fetch = fetchMock as typeof fetch;

    const { OpenAICreativeIntelligenceProvider } =
      await import("@/lib/ai/providers");
    const brief =
      await new OpenAICreativeIntelligenceProvider().generateCreativeBrief({
        brand: {
          id: "brand-id",
          workspace_id: "workspace-id",
          name: "Test brand",
          website_url: null,
          industry: null,
          short_description: null,
          detailed_description: null,
          target_audience: null,
          brand_voice: null,
          visual_style: null,
          primary_colour: "#000000",
          secondary_colour: "#111111",
          accent_colour: "#222222",
          light_background_colour: "#ffffff",
          dark_background_colour: "#000000",
          default_call_to_action: null,
          brand_guidelines: null,
          required_phrases: [],
          prohibited_words: [],
          logo_asset_id: null,
          onboarding_status: "COMPLETE",
          updated_at: "2026-08-12T00:00:00.000Z",
        },
        objective: "Test the image subject boundary",
        offer: "Test offer",
      });

    expect(brief.imageSubject).toHaveLength(300);
  });

  it("finishes an evidence-bound Autopilot brief deterministically when all text models fail", async () => {
    globalThis.fetch = vi.fn(async () =>
      Response.json(
        { error: { message: "All configured text models are unavailable" } },
        { status: 503 },
      ),
    ) as typeof fetch;

    const { OpenAICreativeIntelligenceProvider } =
      await import("@/lib/ai/providers");
    const brief =
      await new OpenAICreativeIntelligenceProvider().generateCreativeBrief({
        brand: {
          id: "brand-id",
          workspace_id: "workspace-id",
          name: "North & Needle",
          website_url: null,
          industry: "Hair salon",
          short_description: "A neighbourhood colour and cutting salon.",
          detailed_description: null,
          target_audience: null,
          brand_voice: null,
          visual_style: null,
          primary_colour: "#111111",
          secondary_colour: "#eeeeee",
          accent_colour: "#d06b8a",
          light_background_colour: "#ffffff",
          dark_background_colour: "#111111",
          default_call_to_action: "Book online",
          brand_guidelines: null,
          required_phrases: [],
          prohibited_words: [],
          logo_asset_id: null,
          onboarding_status: "COMPLETE",
          updated_at: new Date().toISOString(),
        },
        objective: "Spotlight balayage appointments",
        offer:
          "Colour consultations are available before balayage appointments.",
        audience: "People interested in balayage appointments",
        additionalInstructions:
          "Verified topic: Balayage appointments. AI supporting visuals are disabled for this Autopilot slot.",
      });

    expect(brief.headline).toBe("Balayage appointments");
    expect(brief.caption).toBe(
      "Colour consultations are available before balayage appointments.",
    );
    expect(brief.callToAction).toBe("Book online");
    expect(brief.hashtags).toEqual([]);
  });
});
