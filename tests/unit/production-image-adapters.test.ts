import { describe, expect, it } from "vitest";
import { createOpenAiProductionAdapter } from "@/lib/ai-image/providers/production-adapters";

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
});
