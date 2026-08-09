import { describe, expect, it } from "vitest";
import { CreativePlanningError } from "@/lib/domain/errors";
import { serializeWorkerError } from "@/lib/jobs/process-generation-job";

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

  it("retains ordinary domain errors", () => {
    const failure = serializeWorkerError(
      new CreativePlanningError("The upstream provider timed out."),
    );

    expect(failure.code).toBe("CREATIVE_PLANNING_FAILED");
  });
});
