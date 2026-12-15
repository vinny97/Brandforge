import { describe, expect, it, vi } from "vitest";
import { RunPodImageEditAdapter } from "@/lib/ai-media/providers/runpod-edit";
import { IdeogramEditAdapter } from "@/lib/ai-media/providers/ideogram-edit";
import { GoogleNanoBananaEditAdapter } from "@/lib/ai-media/providers/google-nano-banana";
import { CentralAiMediaRouter } from "@/lib/ai-media/router";
import { selectRecommendedEditModel } from "@/lib/ai-media/models";
import { AiMediaProviderError } from "@/lib/ai-media/errors";

const SAMPLE_PNG_B64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const SAMPLE_PNG_BUFFER = Buffer.from(SAMPLE_PNG_B64, "base64");

describe("Phase 2: AI Image Editing Models & Routing", () => {
  it("routes Seedream 4.0 Edit and Qwen Image Edit 2511 through RunPod", async () => {
    const runpodFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          id: "rp-edit-1",
          status: "COMPLETED",
          output: {
            images: [`data:image/png;base64,${SAMPLE_PNG_B64}`],
            cost: 0.015,
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );

    const runpodEdit = new RunPodImageEditAdapter({
      apiKey: "rpa-test-key-123456",
      baseUrl: "https://api.runpod.ai/v2",
      seedreamEditEndpoint: "seedream-v4-edit",
      qwenEdit2511Endpoint: "qwen-image-edit-2511",
      timeoutMs: 5000,
      fetchImpl: runpodFetch,
    });

    const router = new CentralAiMediaRouter({
      imageAdapters: [],
      editAdapters: [runpodEdit],
      maxRetries: 0,
      sleep: async () => {},
    });

    const seedreamRes = await router.editImage({
      modelKey: "seedream-4.0-edit",
      request: {
        instruction: "Replace background with bright studio cyclorama",
        taskType: "background_change",
        preserveTextAndLogos: true,
        quality: "high",
        sourceImageBuffer: SAMPLE_PNG_BUFFER,
        sourceMimeType: "image/png",
        idempotencyKey: "edit-1",
      },
    });
    expect(seedreamRes.provider).toBe("runpod");
    expect(seedreamRes.modelKey).toBe("seedream-4.0-edit");
    expect(seedreamRes.actualCostUsd).toBe(0.015);

    const qwenEditRes = await router.editImage({
      modelKey: "qwen-image-edit-2511",
      request: {
        instruction: "Make lighting warmer and brighter",
        taskType: "lighting_improvement",
        preserveTextAndLogos: false,
        quality: "standard",
        sourceImageBuffer: SAMPLE_PNG_BUFFER,
        sourceMimeType: "image/png",
        idempotencyKey: "edit-2",
      },
    });
    expect(qwenEditRes.provider).toBe("runpod");
    expect(qwenEditRes.modelKey).toBe("qwen-image-edit-2511");
    expect(runpodFetch).toHaveBeenCalledTimes(2);
  });

  it("enforces Ideogram commercial licensing approval and falls back to Nano Banana when unapproved", async () => {
    const ideogramUnapproved = new IdeogramEditAdapter({
      apiKey: "ideo-test-key-123456",
      baseUrl: "https://api.ideogram.ai",
      modelId: "V_4_6_PRECISE_EDIT",
      commercialLicenseApproved: false,
      timeoutMs: 5000,
      fetchImpl: vi.fn(),
    });
    expect(ideogramUnapproved.isConfigured()).toBe(false);

    const googleFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    inlineData: {
                      mimeType: "image/png",
                      data: SAMPLE_PNG_B64,
                    },
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    const nanoBanana = new GoogleNanoBananaEditAdapter({
      apiKey: "google-test-key-123456",
      modelId: "gemini-2.5-flash-image-preview",
      timeoutMs: 5000,
      fetchImpl: googleFetch,
    });

    const router = new CentralAiMediaRouter({
      imageAdapters: [],
      editAdapters: [ideogramUnapproved, nanoBanana],
      maxRetries: 0,
      sleep: async () => {},
    });

    const result = await router.editImage({
      modelKey: "ideogram-4.6-precise-edit",
      fallbackModelKey: "nano-banana",
      request: {
        instruction: "Change bottle color to emerald green, keep logo untouched",
        taskType: "text_logo_preserving",
        preserveTextAndLogos: true,
        quality: "premium",
        sourceImageBuffer: SAMPLE_PNG_BUFFER,
        sourceMimeType: "image/png",
        idempotencyKey: "edit-3",
      },
    });

    expect(result.provider).toBe("google");
    expect(result.modelKey).toBe("nano-banana");
    expect(result.fallbackUsed).toBe(true);
    expect(googleFetch).toHaveBeenCalledTimes(1);
  });

  it("rejects direct Ideogram edit call when commercial license is not approved", async () => {
    const ideogram = new IdeogramEditAdapter({
      apiKey: "ideo-test-key-123456",
      commercialLicenseApproved: false,
      timeoutMs: 5000,
      fetchImpl: vi.fn(),
    });

    await expect(
      ideogram.edit({
        modelKey: "ideogram-4.6-precise-edit",
        providerModelId: "V_4_6_PRECISE_EDIT",
        instruction: "Remove chair",
        taskType: "object_removal",
        preserveTextAndLogos: true,
        quality: "high",
        sourceImageBuffer: SAMPLE_PNG_BUFFER,
        sourceMimeType: "image/png",
        idempotencyKey: "edit-unlicensed",
      }),
    ).rejects.toThrow(AiMediaProviderError);
  });

  it("selects appropriate edit model by task type and quality", () => {
    expect(
      selectRecommendedEditModel({
        taskType: "lighting_improvement",
        quality: "standard",
      }),
    ).toBe("qwen-image-edit-2511");

    expect(
      selectRecommendedEditModel({
        taskType: "text_logo_preserving",
        quality: "premium",
        preserveTextAndLogos: true,
        ideogramAvailable: true,
      }),
    ).toBe("ideogram-4.6-precise-edit");

    expect(
      selectRecommendedEditModel({
        taskType: "text_logo_preserving",
        quality: "premium",
        preserveTextAndLogos: true,
        ideogramAvailable: false,
      }),
    ).toBe("nano-banana");
  });
});
