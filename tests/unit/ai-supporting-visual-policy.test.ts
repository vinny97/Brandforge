import { describe, expect, it } from "vitest";

import { aiSupportingVisualProvenance, evaluateAiSupportingVisualRequest } from "@/lib/assets/ai-supporting-visual-policy";

describe("AI supporting visual policy", () => {
  it("requires explicit confirmation and only permits safe illustrative categories", () => {
    expect(evaluateAiSupportingVisualRequest({ category: "ABSTRACT_EDITORIAL", userConfirmed: false, promptIntent: "warm abstract shapes" })).toMatchObject({ allowed: false, code: "CONFIRMATION_REQUIRED" });
    expect(evaluateAiSupportingVisualRequest({ category: "PREMISES", userConfirmed: true, promptIntent: "a shop interior" })).toMatchObject({ allowed: false, code: "UNSAFE_CATEGORY" });
  });

  it("generates a constrained prompt and marks the visual pending approval", () => {
    const result = evaluateAiSupportingVisualRequest({ category: "SEASONAL_ILLUSTRATION", userConfirmed: true, promptIntent: "autumnal paper-cut leaves" });
    expect(result).toMatchObject({ allowed: true, approvalStatus: "PENDING", creditAction: "IMAGE_GENERATION" });
    if (result.allowed) expect(result.prompt).toContain("Do not depict a real product");
  });

  it("records durable provenance that cannot imply a real business asset", () => {
    expect(aiSupportingVisualProvenance({ category: "TEXTURE", provider: "openai", model: "image-model", promptHash: "abc" })).toMatchObject({ sourceType: "AI_GENERATED", approvalRequired: true, mayRepresentRealBusiness: false });
  });
});
