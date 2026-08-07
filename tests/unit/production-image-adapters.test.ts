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

  it("fails closed when Gemini fallback configuration is missing", async () => {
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

  it("keeps Gemini off the default chain when OpenRouter is primary", () => {
    const chain = resolveProductionImageProviderChain({
      primary: "riverflow",
      fallback: "openai",
      environment: {
        GEMINI_API_KEY: "AIzaSyDummyGeminiKeyForUnitTests123",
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

  it("adds Gemini only when FEATURE_GEMINI_IMAGE_FALLBACK=true", () => {
    const chain = resolveProductionImageProviderChain({
      primary: "riverflow",
      fallback: "openai",
      environment: {
        GEMINI_API_KEY: "AIzaSyDummyGeminiKeyForUnitTests123",
        OPENROUTER_API_KEY: "sk-or-test",
        OPENAI_API_KEY: "sk-test",
        FEATURE_GEMINI_IMAGE_FALLBACK: "true",
        RIVERFLOW_STANDARD_MODEL: "sourceful/riverflow-v2.5-fast",
      } as unknown as NodeJS.ProcessEnv,
    });
    expect(chain.map((provider) => provider.name)).toEqual([
      "riverflow",
      "openai",
      "gemini",
    ]);
  });
});
