import { describe, expect, it } from "vitest";
import { CreativePlanningError } from "@/lib/domain/errors";
import {
  classifyCreativeWorkerFailure,
  serializeWorkerError,
} from "@/lib/jobs/process-generation-job";
import { LayeredHtmlRendererError } from "@/lib/creatives/html-renderer/production-adapter";

describe("generation job failure classification", () => {
  it("makes exhausted provider credit terminal rather than retryable", () => {
    const failure = serializeWorkerError(
      new CreativePlanningError(
        "429 You have no credits remaining. Add credits to continue using the API.",
      ),
    );

    expect(failure.code).toBe("AI_PROVIDER_CREDITS_EXHAUSTED");
    expect(failure.message).toContain("no credits remaining");
  });

  it("recognises OpenRouter's free-model daily-limit message", () => {
    const failure = serializeWorkerError(
      new CreativePlanningError(
        "Rate limit exceeded: free-models-per-day. Add 5 credits to unlock 1000 free model requests per day.",
      ),
    );

    expect(failure.code).toBe("AI_PROVIDER_CREDITS_EXHAUSTED");
  });

  it("retains ordinary domain errors", () => {
    const failure = serializeWorkerError(
      new CreativePlanningError("The upstream provider timed out."),
    );

    expect(failure.code).toBe("CREATIVE_PLANNING_FAILED");
  });

  it("makes an exhausted creative-brief provider chain terminal", () => {
    const failure = serializeWorkerError(
      new CreativePlanningError(
        "Structured completion failed [creative_brief] requested=openrouter: all providers failed",
      ),
    );

    expect(failure.code).toBe("AI_PROVIDER_CHAIN_EXHAUSTED");
  });

  it("retains renderer error codes and reports the rendering stage", () => {
    const failure = serializeWorkerError(
      new LayeredHtmlRendererError("HTML_RENDERER_RUNTIME_UNAVAILABLE", [
        { error: "browserType.launch: executable doesn't exist" },
      ]),
    );
    const classification = classifyCreativeWorkerFailure({
      jobType: "CREATIVE_PLANNING",
      code: failure.code,
    });

    expect(failure.code).toBe("HTML_RENDERER_RUNTIME_UNAVAILABLE");
    expect(failure.message).toContain("browserType.launch");
    expect(classification.stageHint).toBe("creative_render");
    expect(classification.userMessage).toContain("could not render");
  });

});
