import { describe, expect, it, vi } from "vitest";
import { QwenCloudImageAdapter } from "@/lib/ai-media/providers/qwen-cloud";
import { OpenRouterAiImageAdapter } from "@/lib/ai-media/providers/openrouter-image";
import { RunPodImageAdapter } from "@/lib/ai-media/providers/runpod-image";
import { CentralAiMediaRouter } from "@/lib/ai-media/router";
import { AiMediaProviderError } from "@/lib/ai-media/errors";

const SAMPLE_PNG_B64 =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

describe("Phase 1: AI Media Image Generation & Provider Routing", () => {
  it("routes qwen-image-3 to Qwen Cloud as primary provider by default", async () => {
    const qwenFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          request_id: "req-qwen-1",
          output: {
            choices: [{ message: { content: [{ image: SAMPLE_PNG_B64 }] } }],
          },
          usage: { cost: 0.024 },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );

    const qwenAdapter = new QwenCloudImageAdapter({
      apiKey: "qwen-test-key-123456",
      baseUrl: "https://dashscope-intl.aliyuncs.com/api/v1",
      qwenImage3Model: "qwen-image-3",
      timeoutMs: 5000,
      fetchImpl: qwenFetch,
    });
    const openRouterAdapter = new OpenRouterAiImageAdapter({
      apiKey: "sk-or-test-key-123456",
      timeoutMs: 5000,
      fetchImpl: vi.fn(),
    });

    const router = new CentralAiMediaRouter({
      imageAdapters: [qwenAdapter, openRouterAdapter],
      maxRetries: 0,
      sleep: async () => {},
    });

    const result = await router.generateImage({
      modelKey: "qwen-image-3",
      prompt: "Minimalist studio photo of a ceramic coffee mug",
      aspectRatio: "1:1",
      quality: "standard",
      idempotencyKey: "test-idem-1",
    });

    expect(result.provider).toBe("qwen-cloud");
    expect(result.requestedProvider).toBe("qwen-cloud");
    expect(result.fallbackUsed).toBe(false);
    expect(result.actualCostUsd).toBe(0.024);
    expect(result.costIsFinal).toBe(true);
    expect(result.imageBuffer.byteLength).toBeGreaterThan(0);
    expect(qwenFetch).toHaveBeenCalledTimes(1);
  });

  it("falls back from Qwen Cloud to OpenRouter when Qwen Cloud fails transiently", async () => {
    const qwenFetch = vi.fn(async () =>
      new Response(JSON.stringify({ message: "Service overloaded" }), {
        status: 503,
        headers: { "content-type": "application/json" },
      }),
    );
    const openRouterFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          id: "or-gen-99",
          choices: [
            {
              message: {
                images: [{ image_url: { url: SAMPLE_PNG_B64 } }],
              },
            },
          ],
          usage: { cost: 0.031 },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );

    const router = new CentralAiMediaRouter({
      imageAdapters: [
        new QwenCloudImageAdapter({
          apiKey: "qwen-test-key-123456",
          baseUrl: "https://dashscope-intl.aliyuncs.com/api/v1",
          qwenImage3Model: "qwen-image-3",
          timeoutMs: 5000,
          fetchImpl: qwenFetch,
        }),
        new OpenRouterAiImageAdapter({
          apiKey: "sk-or-test-key-123456",
          siteUrl: "https://brand-forge.co.uk",
          appName: "BrandForge",
          qwenImage3Model: "qwen/qwen-image-3",
          timeoutMs: 5000,
          fetchImpl: openRouterFetch,
        }),
      ],
      maxRetries: 1,
      sleep: async () => {},
    });

    const result = await router.generateImage({
      modelKey: "qwen-image-3",
      prompt: "Sunlit skincare bottle on travertine stone",
      aspectRatio: "4:5",
      quality: "high",
      idempotencyKey: "test-idem-fallback",
    });

    expect(result.provider).toBe("openrouter");
    expect(result.requestedProvider).toBe("qwen-cloud");
    expect(result.fallbackUsed).toBe(true);
    expect(result.fallbackReason).toContain("503");
    expect(result.actualCostUsd).toBe(0.031);
    expect(qwenFetch).toHaveBeenCalledTimes(2); // 1 initial + 1 retry
    expect(openRouterFetch).toHaveBeenCalledTimes(1);
  });

  it("supports Qwen Image 2.1 Turbo on OpenRouter", async () => {
    const openRouterFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          id: "or-turbo-1",
          data: [{ b64_json: SAMPLE_PNG_B64.split(",")[1] }],
          usage: { cost: 0.011 },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );

    const router = new CentralAiMediaRouter({
      imageAdapters: [
        new OpenRouterAiImageAdapter({
          apiKey: "sk-or-test-key-123456",
          siteUrl: "https://brand-forge.co.uk",
          appName: "BrandForge",
          qwenImage21TurboModel: "qwen/qwen-image-2.1-turbo",
          timeoutMs: 5000,
          fetchImpl: openRouterFetch,
        }),
      ],
      maxRetries: 0,
      sleep: async () => {},
    });

    const result = await router.generateImage({
      modelKey: "qwen-image-2.1-turbo",
      prompt: "Clean flatlay of bakery pastries",
      aspectRatio: "16:9",
      quality: "standard",
      idempotencyKey: "test-idem-turbo",
    });

    expect(result.provider).toBe("openrouter");
    expect(result.modelKey).toBe("qwen-image-2.1-turbo");
    expect(result.actualCostUsd).toBe(0.011);
    expect(result.width).toBe(1344);
    expect(result.height).toBe(768);
  });

  it("supports Seedream 4.0 T2I on RunPod with async polling fallback", async () => {
    let callCount = 0;
    const runpodFetch = vi.fn(async (url: string | URL | Request) => {
      callCount += 1;
      const target = String(url);
      if (target.endsWith("/runsync")) {
        return new Response(
          JSON.stringify({ id: "rp-job-1", status: "IN_PROGRESS" }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      return new Response(
        JSON.stringify({
          id: "rp-job-1",
          status: "COMPLETED",
          output: { images: [SAMPLE_PNG_B64], cost: 0.027 },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    });

    const router = new CentralAiMediaRouter({
      imageAdapters: [
        new RunPodImageAdapter({
          apiKey: "rpa-test-key-123456",
          baseUrl: "https://api.runpod.ai/v2",
          seedreamT2iEndpoint: "seedream-v4-t2i",
          timeoutMs: 5000,
          pollIntervalMs: 1,
          maxPollAttempts: 3,
          fetchImpl: runpodFetch,
        }),
      ],
      maxRetries: 0,
      sleep: async () => {},
    });

    const result = await router.generateImage({
      modelKey: "seedream-4.0-t2i",
      prompt: "Editorial fashion portrait in warm evening light",
      aspectRatio: "9:16",
      quality: "high",
      idempotencyKey: "test-idem-seedream",
    });

    expect(result.provider).toBe("runpod");
    expect(result.modelKey).toBe("seedream-4.0-t2i");
    expect(result.actualCostUsd).toBe(0.027);
    expect(callCount).toBe(2);
  });

  it("blocks Qwen Image 3 Pro when API access flag is disabled", async () => {
    const router = new CentralAiMediaRouter({
      imageAdapters: [
        new QwenCloudImageAdapter({
          apiKey: "qwen-test-key-123456",
          baseUrl: "https://dashscope-intl.aliyuncs.com/api/v1",
          qwenImage3ProEnabled: false,
          timeoutMs: 5000,
          fetchImpl: vi.fn(),
        }),
      ],
      maxRetries: 0,
      sleep: async () => {},
    });

    await expect(
      router.generateImage({
        modelKey: "qwen-image-3-pro",
        prompt: "Luxury watch macro shot",
        aspectRatio: "1:1",
        quality: "premium",
        idempotencyKey: "test-idem-pro",
      }),
    ).rejects.toThrow(AiMediaProviderError);
  });
});
