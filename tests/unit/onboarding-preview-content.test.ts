import { describe, expect, it } from "vitest";
import {
  buildPreviewContent,
  previewBusinessType,
  rankPreviewItems,
} from "@/lib/onboarding/preview-content";

describe("onboarding preview content", () => {
  it("routes SaaS content and selects a varied free preview", () => {
    const plan = buildPreviewContent({
      name: "Pulseboard",
      industry: "SaaS",
      shortDescription: "A workspace for campaign teams to plan launches.",
      targetAudience: "lean marketing teams",
      offerings: ["Campaign workspace"],
      cta: "See the workspace",
    });
    const ranked = rankPreviewItems(plan.items);

    expect(plan.businessType).toBe("SAAS");
    expect(ranked).toHaveLength(12);
    expect(
      ranked
        .filter((item) => item.accessState === "FREE_PREVIEW")
        .map((item) => item.itemKey)
        .sort(),
    ).toEqual(["education", "promotion", "spotlight"]);
    expect(
      new Set(
        ranked
          .filter((item) => item.accessState === "FREE_PREVIEW")
          .map((item) => item.contentPillar),
      ).size,
    ).toBe(3);
    expect(ranked.some((item) => item.platform === "LINKEDIN")).toBe(true);
  });

  it("uses conservative business-type matching when evidence is limited", () => {
    expect(previewBusinessType({ industry: "Local plumbing service" })).toBe(
      "LOCAL_SERVICE",
    );
    expect(
      previewBusinessType({ description: "Independent creative practice" }),
    ).toBe("OTHER");
  });

  it("keeps the free previews useful when locked content is disabled", () => {
    const plan = buildPreviewContent({
      name: "Pulseboard",
      industry: "SaaS",
      offerings: ["Campaign workspace"],
      includeLocked: false,
    });

    expect(plan.items).toHaveLength(3);
    expect(
      plan.items.every((item) => item.accessState === "FREE_PREVIEW"),
    ).toBe(true);
  });
});
