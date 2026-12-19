import { describe, expect, it } from "vitest";

import { normalizeHttpError } from "@/lib/ai-media/errors";

describe("ai-media HTTP error classification", () => {
  it("treats a missing provider model as fallback-eligible", () => {
    // DashScope rejects a misconfigured model id with HTTP 400
    // "Model not exist." — that is a provider configuration problem, not a
    // request defect, so the router must fall through to the next provider.
    const error = normalizeHttpError({
      provider: "qwen-cloud",
      status: 400,
      message: "Model not exist.",
    });
    expect(error.code).toBe("INVALID_REQUEST");
    expect(error.fallbackEligible).toBe(true);
    expect(error.retryable).toBe(false);
  });

  it("treats model_not_found style errors as fallback-eligible", () => {
    const error = normalizeHttpError({
      provider: "openrouter",
      status: 404,
      message: "model_not_found: The model qwen/qwen-image-3 does not exist.",
    });
    expect(error.code).toBe("INVALID_REQUEST");
    expect(error.fallbackEligible).toBe(true);
  });

  it("keeps genuinely invalid requests non-fallback-eligible", () => {
    const error = normalizeHttpError({
      provider: "openrouter",
      status: 400,
      message: "Prompt exceeds the maximum allowed length.",
    });
    expect(error.code).toBe("INVALID_REQUEST");
    expect(error.fallbackEligible).toBe(false);
  });

  it("keeps moderation rejections non-fallback-eligible", () => {
    const error = normalizeHttpError({
      provider: "openrouter",
      status: 400,
      message: "Request violated the content policy.",
    });
    expect(error.code).toBe("MODERATION_REJECTED");
    expect(error.fallbackEligible).toBe(false);
  });
});
