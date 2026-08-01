import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  PLATFORM_OUTPUT_FORMATS,
  platformOutputLabel,
} from "@/lib/creatives/platform-output";
import { createTikTokSlideshowStrategy } from "@/lib/creatives/tiktok-slideshow/generate-strategy";
import { sourcePolicyForTikTokSlide } from "@/lib/creatives/tiktok-slideshow/slide-source-policy";
import { tikTokSlideshowStrategySchema } from "@/lib/creatives/tiktok-slideshow/schema";
import { campaignFormatLabel } from "@/lib/social/capability-types";

const migration = readFileSync(
  "supabase/migrations/202608010006_tiktok_slideshow_domain.sql",
  "utf8",
);
const persistence = readFileSync(
  "lib/creatives/tiktok-slideshow/persistence.ts",
  "utf8",
);

describe("TikTok Slideshow domain", () => {
  it("uses the customer-facing name and shared platform output vocabulary", () => {
    expect(PLATFORM_OUTPUT_FORMATS).toContain("tiktok_slideshow");
    expect(platformOutputLabel("tiktok_slideshow")).toBe("TikTok Slideshow");
    expect(campaignFormatLabel("NATIVE_PHOTO_SLIDESHOW")).toBe(
      "TikTok Slideshow",
    );
  });

  it("implements all five initial narrative families", () => {
    const cases = [
      {
        expected: "problem_solution",
        input: { objective: "Help customers make a better choice" },
      },
      {
        expected: "educational_list",
        input: { objective: "Five tips for a better launch" },
      },
      {
        expected: "founder_story",
        input: { objective: "Share our journey", hasFounderStory: true },
      },
      {
        expected: "product_walkthrough",
        input: { objective: "Show the workflow", hasProductScreenshots: true },
      },
      {
        expected: "before_after",
        input: {
          objective: "Explain the transformation",
          hasBeforeAfterEvidence: true,
        },
      },
    ] as const;

    for (const item of cases) {
      const strategy = createTikTokSlideshowStrategy({
        brandName: "BrandForge",
        ...item.input,
      });
      expect(strategy.narrativeType).toBe(item.expected);
      expect(strategy.slideCount).toBeGreaterThanOrEqual(4);
      expect(strategy.slideCount).toBeLessThanOrEqual(8);
      expect(strategy.slides[0].role).toBe("hook");
      expect(strategy.slides.at(-1)?.role).toBe("cta");
    }
  });

  it("supports variable 4 to 8 slide stories without using AI as proof", () => {
    expect(
      createTikTokSlideshowStrategy({
        brandName: "BrandForge",
        objective: "Teach a useful process",
        requestedSlideCount: 4,
      }).slides,
    ).toHaveLength(4);
    expect(
      createTikTokSlideshowStrategy({
        brandName: "BrandForge",
        objective: "Teach a useful process",
        requestedSlideCount: 8,
      }).slides,
    ).toHaveLength(8);
    expect(sourcePolicyForTikTokSlide("proof").sources).not.toContain(
      "riverflow_supporting_visual",
    );
  });

  it("rejects a strategy whose declared and actual slide counts diverge", () => {
    const strategy = createTikTokSlideshowStrategy({
      brandName: "BrandForge",
      objective: "Teach a useful process",
    });
    expect(
      tikTokSlideshowStrategySchema.safeParse({
        ...strategy,
        slideCount: strategy.slideCount - 1,
      }).success,
    ).toBe(false);
  });

  it("extends the existing carousel records rather than creating a duplicate slide system", () => {
    expect(migration).toContain("alter table public.carousel_slides");
    expect(migration).toContain("'TIKTOK_SLIDESHOW'");
    expect(migration).toContain("'tiktok_slideshow'");
    expect(migration).toContain("multi_slide_config jsonb");
    expect(migration).not.toContain("create table public.tiktok_slideshows");
    expect(persistence).toContain('.from("carousel_slides")');
    expect(persistence).toContain('platform_output_format: "tiktok_slideshow"');
  });
});
