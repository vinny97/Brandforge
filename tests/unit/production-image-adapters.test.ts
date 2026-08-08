import { describe, expect, it } from "vitest";
import {
  createGeminiProductionAdapter,
  createOpenAiProductionAdapter,
  resolveProductionImageProviderChain,
} from "@/lib/ai-image/providers/production-adapters";

describe("production image adapters", () => {
  it("fails closed when OpenAI fallback configuration is missing", async () => {
    await expect(
      createOpenAiProductionAdapter({} as NodeJS.ProcessEnv).generate({
        workspaceId: "w",
        brandId: "b",
        prompt: "abstract scene",
        restrictions: [],
        width: 1080,
        height: 1080,
        aspectRatio: "1:1",
        purpose: "supporting_scene",
        idempotencyKey: "idempotent-key",
      }),
    ).rejects.toMatchObject({ code: "CONFIGURATION" });
  });

  it("fails closed when Google image configuration is missing", async () => {
    await expect(
      createGeminiProductionAdapter({} as NodeJS.ProcessEnv).generate({
        workspaceId: "w",
        brandId: "b",
        prompt: "abstract scene",
        restrictions: [],
        width: 1080,
        height: 1080,
        aspectRatio: "1:1",
        purpose: "supporting_scene",
        idempotencyKey: "idempotent-key",
      }),
    ).rejects.toMatchObject({ code: "CONFIGURATION" });
  });

  it("defaults to OpenRouter Riverflow then Google image when both configured", () => {
    const chain = resolveProductionImageProviderChain({
      environment: {
        GOOGLE_API_KEY: "AIzaSyDummyGoogleCloudApiKey123456",
        GOOGLE_CLOUD_PROJECT: "brandforge-prod",
        GOOGLE_CLOUD_LOCATION: "global",
        GEMINI_IMAGE_MODEL: "gemini-3.1-flash-image",
        OPENROUTER_API_KEY: "sk-or-test",
        OPENAI_API_KEY: "sk-test",
        RIVERFLOW_STANDARD_MODEL: "sourceful/riverflow-v2.5-fast",
      } as unknown as NodeJS.ProcessEnv,
    });
    expect(chain.map((provider) => provider.name)).toEqual([
      "riverflow",
      "gemini",
      "openai",
    ]);
  });

  it("uses OpenRouter Riverflow first when Google image is not configured", () => {
    const chain = resolveProductionImageProviderChain({
      environment: {
        OPENROUTER_API_KEY: "sk-or-test",
        OPENAI_API_KEY: "sk-test",
        RIVERFLOW_STANDARD_MODEL: "sourceful/riverflow-v2.5-fast",
      } as unknown as NodeJS.ProcessEnv,
    });
    expect(chain.map((provider) => provider.name)).toEqual([
      "riverflow",
      "openai",
    ]);
  });
});
