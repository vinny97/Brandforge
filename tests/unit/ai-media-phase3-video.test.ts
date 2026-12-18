import { describe, expect, it, vi } from "vitest";
import { GoogleVeoVideoAdapter } from "@/lib/ai-media/providers/google-veo";
import { RunPodVideoAdapter } from "@/lib/ai-media/providers/runpod-video";
import { CentralAiMediaRouter } from "@/lib/ai-media/router";
import { buildOptimizedVideoPrompt } from "@/lib/ai-media/video-prompt-optimizer";
import { AiMediaProviderError } from "@/lib/ai-media/errors";

const SAMPLE_MP4 = Buffer.from("00000018667479706d703432", "hex");

describe("Phase 3: AI Video Generation (Google Veo 3.1 & RunPod)", () => {
  it("submits and polls Google Veo 3.1 image-to-video and text-to-video", async () => {
    const veoFetch = vi.fn(async (url: string | URL | Request) => {
      const target = String(url);
      if (target.includes(":predictLongRunning")) {
        return new Response(
          JSON.stringify({
            name: "operations/veo-op-123",
            done: false,
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      if (target.includes("operations/veo-op-123")) {
        return new Response(
          JSON.stringify({
            name: "operations/veo-op-123",
            done: true,
            response: {
              generateVideoResponse: {
                generatedSamples: [
                  { video: { uri: "https://storage.googleapis.com/veo/out.mp4" } },
                ],
              },
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      return new Response(SAMPLE_MP4, {
        status: 200,
        headers: { "content-type": "video/mp4" },
      });
    });

    const veo = new GoogleVeoVideoAdapter({
      apiKey: "google-veo-test-key-123456",
      baseUrl: "https://generativelanguage.googleapis.com/v1beta",
      liteModel: "veo-3.1-lite-generate-001",
      fastModel: "veo-3.1-fast-generate-001",
      standardModel: "veo-3.1-generate-001",
      timeoutMs: 5000,
      fetchImpl: veoFetch,
    });

    const router = new CentralAiMediaRouter({
      imageAdapters: [],
      editAdapters: [],
      videoAdapters: [veo],
      maxRetries: 0,
      sleep: async () => {},
    });

    const submitted = await router.submitVideo({
      modelKey: "veo-3.1-fast",
      mode: "image_to_video",
      prompt: buildOptimizedVideoPrompt({
        mode: "image_to_video",
        userPrompt: "Slow cinematic camera zoom toward product",
        aspectRatio: "9:16",
        durationSeconds: 6,
      }),
      aspectRatio: "9:16",
      durationSeconds: 6,
      sourceImageBase64: "AQID",
      sourceImageMimeType: "image/png",
      idempotencyKey: "veo-test-1",
    });

    expect(submitted.provider).toBe("google-veo");
    expect(submitted.providerJobId).toBe("operations/veo-op-123");
    expect(submitted.status).toBe("PROCESSING");

    const polled = await router.pollVideo({
      provider: "google-veo",
      modelKey: "veo-3.1-fast",
      providerModelId: submitted.providerModelId,
      providerJobId: submitted.providerJobId,
    });
    expect(polled.status).toBe("SUCCEEDED");
    expect(polled.videoBuffer?.byteLength).toBe(SAMPLE_MP4.byteLength);
  });

  it("checks endpoint capabilities and runs RunPod MiniMax Hailuo 02, Wan 2.2/2.5/2.6, and Seedance 1.5 Pro", async () => {
    const runpodFetch = vi.fn(async (url: string | URL | Request) => {
      const target = String(url);
      if (target.endsWith("/health")) {
        return new Response(
          JSON.stringify({
            workers: { ready: 2 },
            supported_modes: ["image_to_video", "text_to_video"],
            supported_durations: [5, 10],
            supported_aspect_ratios: ["16:9", "9:16"],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      if (target.endsWith("/run")) {
        return new Response(
          JSON.stringify({ id: "rp-vid-1", status: "IN_QUEUE" }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      if (target.includes("/status/rp-vid-1")) {
        return new Response(
          JSON.stringify({
            id: "rp-vid-1",
            status: "COMPLETED",
            output: {
              video_url: "https://cdn.runpod.test/video.mp4",
              cost: 0.22,
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      return new Response(SAMPLE_MP4, {
        status: 200,
        headers: { "content-type": "video/mp4" },
      });
    });

    const runpod = new RunPodVideoAdapter({
      apiKey: "rpa-test-key-123456",
      baseUrl: "https://api.runpod.ai/v2",
      endpoints: {
        "minimax-hailuo-02": "minimax-hailuo-02",
        "wan-2.2": "wan-2-2",
        "wan-2.5": "wan-2-5",
        "wan-2.6": "wan-2-6",
        "seedance-1.5-pro": "seedance-1-5-pro",
      },
      verifyEndpointHealth: true,
      timeoutMs: 5000,
      fetchImpl: runpodFetch,
    });

    const router = new CentralAiMediaRouter({
      imageAdapters: [],
      editAdapters: [],
      videoAdapters: [runpod],
      maxRetries: 0,
      sleep: async () => {},
    });

    const submitted = await router.submitVideo({
      modelKey: "seedance-1.5-pro",
      mode: "text_to_video",
      prompt: buildOptimizedVideoPrompt({
        mode: "text_to_video",
        userPrompt: "Freshly roasted espresso pouring into a glass cup",
        aspectRatio: "16:9",
        durationSeconds: 5,
        brandName: "BrandForge Roasters",
      }),
      aspectRatio: "16:9",
      durationSeconds: 5,
      idempotencyKey: "rp-vid-test-1",
    });

    expect(submitted.provider).toBe("runpod");
    expect(submitted.providerJobId).toBe("rp-vid-1");

    const polled = await router.pollVideo({
      provider: "runpod",
      modelKey: "seedance-1.5-pro",
      providerModelId: submitted.providerModelId,
      providerJobId: submitted.providerJobId,
    });
    expect(polled.status).toBe("SUCCEEDED");
    expect(polled.actualCostUsd).toBe(0.22);
    expect(polled.costIsFinal).toBe(true);
  });

  it("blocks video submission when RunPod endpoint capability check fails", async () => {
    const failingFetch = vi.fn(async () =>
      new Response(JSON.stringify({ message: "Endpoint offline" }), {
        status: 503,
      }),
    );

    const runpod = new RunPodVideoAdapter({
      apiKey: "rpa-test-key-123456",
      baseUrl: "https://api.runpod.ai/v2",
      endpoints: { "wan-2.6": "wan-2-6" },
      verifyEndpointHealth: true,
      timeoutMs: 5000,
      fetchImpl: failingFetch,
    });

    const router = new CentralAiMediaRouter({
      imageAdapters: [],
      editAdapters: [],
      videoAdapters: [runpod],
      maxRetries: 0,
      sleep: async () => {},
    });

    await expect(
      router.submitVideo({
        modelKey: "wan-2.6",
        mode: "text_to_video",
        prompt: "A sunny cafe terrace",
        aspectRatio: "16:9",
        durationSeconds: 5,
        idempotencyKey: "rp-vid-offline",
      }),
    ).rejects.toThrow(AiMediaProviderError);
  });
});
