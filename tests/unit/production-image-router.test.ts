import { describe, expect, it } from "vitest";
import {
  generateProductionImage,
  validateProductionImageProviderConfig,
} from "@/lib/ai-image/providers/production-router";
import {
  ProductionImageProviderError,
  type ProductionImageProvider,
} from "@/lib/ai-image/providers/production-types";
const request = {
  workspaceId: "w",
  brandId: "b",
  prompt: "abstract workspace",
  restrictions: [],
  width: 1024,
  height: 1024,
  aspectRatio: "1:1",
  purpose: "supporting_scene" as const,
  idempotencyKey: "request-1",
};
describe("production image router", () => {
  it("requires valid Riverflow configuration instead of silently switching", () =>
    expect(() =>
      validateProductionImageProviderConfig({ primary: "riverflow" }),
    ).toThrow(/explicit model/i));
  it("falls back when the primary provider is temporarily unavailable", async () => {
    const primary: ProductionImageProvider = {
      name: "riverflow",
      generate: async () => {
        throw new ProductionImageProviderError("TRANSIENT", "timeout");
      },
    };
    const fallback: ProductionImageProvider = {
      name: "openai",
      generate: async (input) => ({
        provider: "openai",
        providerModel: "gpt-image-2",
        imageBuffer: Buffer.from("x"),
        mimeType: "image/png",
        width: 1,
        height: 1,
        latencyMs: 1,
        metadata: { idempotencyKey: input.idempotencyKey },
      }),
    };
    const result = await generateProductionImage({
      request,
      primary,
      fallback,
    });
    expect(result.metadata.idempotencyKey).toBe("request-1:fallback:openai");
  });

  it("falls back when the primary provider has a non-retryable operational failure such as exhausted credits", async () => {
    const primary: ProductionImageProvider = {
      name: "riverflow",
      generate: async () => {
        throw new ProductionImageProviderError(
          "FAILED",
          "OpenRouter has insufficient credits for this image request.",
        );
      },
    };
    const fallback: ProductionImageProvider = {
      name: "openai",
      generate: async (input) => ({
        provider: "openai",
        providerModel: "gpt-image-2",
        imageBuffer: Buffer.from("x"),
        mimeType: "image/png",
        width: 1,
        height: 1,
        latencyMs: 1,
        metadata: { idempotencyKey: input.idempotencyKey },
      }),
    };
    const result = await generateProductionImage({ request, primary, fallback });
    expect(result.provider).toBe("openai");
    expect(result.metadata.idempotencyKey).toBe("request-1:fallback:openai");
  });

  it("walks Riverflow → OpenAI → Gemini when earlier providers fail", async () => {
    const primary: ProductionImageProvider = {
      name: "riverflow",
      generate: async () => {
        throw new ProductionImageProviderError("TRANSIENT", "timeout");
      },
    };
    const openai: ProductionImageProvider = {
      name: "openai",
      generate: async () => {
        throw new ProductionImageProviderError(
          "FAILED",
          "OpenAI image generation is out of credits.",
        );
      },
    };
    const gemini: ProductionImageProvider = {
      name: "gemini",
      generate: async (input) => ({
        provider: "gemini",
        providerModel: "gemini-2.5-flash-image",
        imageBuffer: Buffer.from("g"),
        mimeType: "image/png",
        width: 1,
        height: 1,
        latencyMs: 1,
        metadata: { idempotencyKey: input.idempotencyKey },
      }),
    };
    const result = await generateProductionImage({
      request,
      primary,
      fallbacks: [openai, gemini],
    });
    expect(result.provider).toBe("gemini");
    expect(result.metadata.idempotencyKey).toBe("request-1:fallback:gemini");
  });
});
