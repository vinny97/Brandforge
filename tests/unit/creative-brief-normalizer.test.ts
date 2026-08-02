import { describe, expect, it } from "vitest";

import { normaliseCreativeBrief } from "@/lib/ai/creative-brief-normalizer";

describe("creative brief normalizer", () => {
  it("fits an oversized CTA at a word boundary before schema validation", () => {
    const result = normaliseCreativeBrief({
      callToAction: "Discover how BrandForge can transform your content today",
      supportingCopy: "Short supporting copy",
    }) as { callToAction: string };

    expect(result.callToAction).toBe("Discover how BrandForge can transform");
    expect(result.callToAction.length).toBeLessThanOrEqual(40);
  });

  it("preserves valid CTAs and fits long supporting copy with an ellipsis", () => {
    const result = normaliseCreativeBrief({
      callToAction: "Book now",
      supportingCopy: "word ".repeat(50),
    }) as { callToAction: string; supportingCopy: string };

    expect(result.callToAction).toBe("Book now");
    expect(result.supportingCopy.length).toBeLessThanOrEqual(180);
    expect(result.supportingCopy.endsWith("…")).toBe(true);
  });

  it("removes em dashes from generated captions", () => {
    const result = normaliseCreativeBrief({
      callToAction: "Learn more",
      supportingCopy: "A useful detail",
      caption: "A specific opening — followed by a natural explanation.",
    }) as { caption: string };

    expect(result.caption).toBe(
      "A specific opening, followed by a natural explanation.",
    );
    expect(result.caption).not.toContain("—");
  });

  it("repairs model hashtags before the strict brief schema validates them", () => {
    const result = normaliseCreativeBrief({
      hashtags: ["#Creator-Marketing", "#Ecommerce Growth", "###Signal!"],
    }) as { hashtags: string[] };

    expect(result.hashtags).toEqual([
      "#CreatorMarketing",
      "#EcommerceGrowth",
      "#Signal",
    ]);
  });
});
