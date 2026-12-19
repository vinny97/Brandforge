import { describe, expect, it, vi } from "vitest";
import { GoogleVeoVideoAdapter } from "@/lib/ai-media/providers/google-veo";
import { CentralAiMediaRouter } from "@/lib/ai-media/router";
import { buildOptimizedVideoPrompt } from "@/lib/ai-media/video-prompt-optimizer";

const SAMPLE_MP4 = Buffer.from("00000018667479706d703432", "hex");

describe("Phase 3: AI Video Generation (Google Veo 3.1)", () => {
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
});
