import { describe, expect, it } from "vitest";

import { buildReferenceCreativePrompt } from "@/lib/creatives/reference-creative-prompt-builder";

describe("reference creative prompt builder", () => {
  it("uses visual-only mode when deterministic text is required", () => {
    const prompt = buildReferenceCreativePrompt({
      businessName: "Treat Street",
      businessDescription: "An independent dessert shop.",
      contentPurpose: "new menu awareness",
      headline: "Try something sweet",
      brandColours: ["#E33B32", "#F5EBE1"],
      visualDirection: "bright editorial collage",
      hasCustomerAsset: true,
      mode: "AI_REFERENCE_VISUAL_ONLY",
    });
    expect(prompt).toContain("composition and style inspiration only");
    expect(prompt).toContain("Do not render any text");
    expect(prompt).toContain("Preserve it faithfully");
  });
});
