import { describe, expect, it, vi } from "vitest";
import { AiMediaProviderError } from "@/lib/ai-media/errors";
import { ModalImageAdapter } from "@/lib/ai-media/providers/modal-image";
import { ModalVideoAdapter } from "@/lib/ai-media/providers/modal-video";
import { CentralAiMediaRouter } from "@/lib/ai-media/router";

const SAMPLE_PNG_B64 =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

describe("Modal GPU Provider Adapters (Milestone 1)", () => {
  it("reports isConfigured=false when MODAL_ENABLED is false or endpointUrl is missing", () => {
    const disabled = new ModalImageAdapter({
      enabled: false,
      endpointUrl: "https://example--brandforge-images-generate.modal.run",
    });
    expect(disabled.isConfigured()).toBe(false);

    const noUrl = new ModalImageAdapter({
      enabled: true,
    });
    expect(noUrl.isConfigured()).toBe(false);

    const configured = new ModalImageAdapter({
      enabled: true,
      endpointUrl: "https://example--brandforge-images-generate.modal.run",
      apiToken: "test-token-1234",
    });
    expect(configured.isConfigured()).toBe(true);
  });

  it("generates an image via ModalImageAdapter with Bearer auth and decodes base64 output", async () => {
    const modalFetch = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const headers = init?.headers as Record<string, string>;
      expect(headers.Authorization).toBe("Bearer modal-secret-token");
      return new Response(
        JSON.stringify({
          id: "modal-img-1",
          status: "SUCCEEDED",
          image_base64: SAMPLE_PNG_B64,
          mime_type: "image/png",
          width: 1024,
          height: 1024,
          execution_time_ms: 420,
          cost_usd: 0.012,
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    });

    const modalAdapter = new ModalImageAdapter({
      enabled: true,
      apiToken: "modal-secret-token",
      endpointUrl: "https://example--brandforge-images-generate.modal.run",
      timeoutMs: 5000,
      fetchImpl: modalFetch,
    });

    const router = new CentralAiMediaRouter({
      imageAdapters: [modalAdapter],
      maxRetries: 0,
      sleep: async () => {},
    });

    const result = await router.generateImage({
      modelKey: "qwen-image-3",
      preferredProvider: "modal",
      prompt: "Studio product shot of a skincare bottle",
      aspectRatio: "1:1",
      quality: "standard",
      idempotencyKey: "modal-idem-1",
    });

    expect(result.provider).toBe("modal");
    expect(result.requestedProvider).toBe("modal");
    expect(result.fallbackUsed).toBe(false);
    expect(result.actualCostUsd).toBe(0.012);
    expect(result.costIsFinal).toBe(true);
    expect(result.latencyMs).toBe(420);
    expect(result.imageBuffer.byteLength).toBeGreaterThan(0);
    expect(modalFetch).toHaveBeenCalledTimes(1);
  });

  it("throws normalized AiMediaProviderError on Modal endpoint failure", async () => {
    const modalFetch = vi.fn(async () =>
      new Response(JSON.stringify({ error: "GPU OOM" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );

    const modalAdapter = new ModalImageAdapter({
      enabled: true,
      endpointUrl: "https://example--brandforge-images-generate.modal.run",
      timeoutMs: 5000,
      fetchImpl: modalFetch,
    });

    await expect(
      modalAdapter.generate({
        modelKey: "qwen-image-3",
        providerModelId: "brandforge-images:qwen-image-3",
        prompt: "Test prompt",
        aspectRatio: "1:1",
        width: 1024,
        height: 1024,
        quality: "standard",
        idempotencyKey: "modal-err-1",
      }),
    ).rejects.toBeInstanceOf(AiMediaProviderError);
  });

  it("submits and polls async video jobs via ModalVideoAdapter", async () => {
    const modalFetch = vi.fn(async (url: RequestInfo | URL) => {
      const target = String(url);
      if (target.endsWith("/submit")) {
        return new Response(
          JSON.stringify({
            job_id: "fc-modal-123",
            status: "QUEUED",
            progress_percent: 0,
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      return new Response(
        JSON.stringify({
          job_id: "fc-modal-123",
          status: "SUCCEEDED",
          progress_percent: 100,
          video_url: "https://cdn.example.com/out.mp4",
          mime_type: "video/mp4",
          cost_usd: 0.14,
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    });

    const adapter = new ModalVideoAdapter({
      enabled: true,
      apiToken: "modal-secret-token",
      endpointUrl: "https://example--brandforge-videos-api.modal.run",
      timeoutMs: 5000,
      fetchImpl: modalFetch,
    });

    const submitted = await adapter.submit({
      modelKey: "wan-2.2",
      providerModelId: "brandforge-videos:wan-2.2",
      mode: "text_to_video",
      prompt: "Slow camera pan over an iced latte",
      aspectRatio: "16:9",
      durationSeconds: 5,
      idempotencyKey: "modal-vid-1",
    });

    expect(submitted.provider).toBe("modal");
    expect(submitted.providerJobId).toBe("fc-modal-123");
    expect(submitted.status).toBe("QUEUED");

    const polled = await adapter.poll({
      modelKey: "wan-2.2",
      providerModelId: "brandforge-videos:wan-2.2",
      providerJobId: "fc-modal-123",
    });

    expect(polled.status).toBe("SUCCEEDED");
    expect(polled.progressPercent).toBe(100);
    expect(polled.videoUrl).toBe("https://cdn.example.com/out.mp4");
    expect(polled.actualCostUsd).toBe(0.14);
  });
});
