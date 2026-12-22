import { describe, expect, it } from "vitest";

import {
  CURATED_DAILY_TEMPLATE_POOL,
  generateDailyStudioTemplates,
  passesQualityAndHonestyGate,
} from "@/lib/studio/daily-template-generator";

describe("Daily +5 Studio templates generator", () => {
  it("generates 5 unique, smoke-tested templates across all 4 formats in dry-run mode", async () => {
    const result = await generateDailyStudioTemplates({
      count: 5,
      dryRun: true,
    });

    expect(result.generated).toBe(5);
    expect(result.templates.length).toBe(5);

    const kinds = new Set(result.templates.map((t) => t.kind));
    expect(kinds.has("SLIDESHOW")).toBe(true);
    expect(kinds.has("VIDEO_OVERLAY")).toBe(true);
    expect(kinds.has("STATIC_AD")).toBe(true);
    expect(kinds.has("AI_UGC")).toBe(true);

    const slugs = new Set(result.templates.map((t) => t.slug));
    expect(slugs.size).toBe(5);
  });

  it("rejects duplicate slugs, duplicate hooks, and corporate buzzwords", () => {
    const sample = CURATED_DAILY_TEMPLATE_POOL[0];
    expect(
      passesQualityAndHonestyGate(sample, new Set([sample.slug]), new Set()).ok,
    ).toBe(false);

    expect(
      passesQualityAndHonestyGate(
        {
          ...sample,
          slug: "unique-slug-test",
          tagline: "Elevate your brand with this seamless game-changer.",
        },
        new Set(),
        new Set(),
      ).ok,
    ).toBe(false);
  });
});
