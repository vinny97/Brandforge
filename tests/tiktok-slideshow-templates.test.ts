import { describe, expect, it } from "vitest";
import sharp from "sharp";

import {
  TIKTOK_SLIDESHOW_TEMPLATES,
  getTikTokSlideshowTemplate,
  selectBestTikTokSlideshowTemplate,
} from "@/lib/creatives/tiktok-slideshow/templates";
import { createTikTokSlideshowStrategy } from "@/lib/creatives/tiktok-slideshow/generate-strategy";
import { renderTikTokSlideshowSlide } from "@/lib/creatives/tiktok-slideshow/slide-renderer";
import {
  resolveAutopilotTikTokSlideshowsPerWeek,
  resolveAutopilotTikTokSlideshowTemplateId,
  selectTikTokSlideshowSlotIndices,
} from "@/lib/creatives/tiktok-slideshow/autopilot-slideshow-service";
import type { TikTokSlideshowVisualMode } from "@/lib/creatives/tiktok-slideshow/types";

describe("TikTok slideshow templates & strategy", () => {
  it("provides 8 curated Fastlane/Reelbase-style templates with valid structure", () => {
    expect(TIKTOK_SLIDESHOW_TEMPLATES.length).toBe(8);
    for (const template of TIKTOK_SLIDESHOW_TEMPLATES) {
      expect(template.beats[0]?.role).toBe("hook");
      expect(template.beats.at(-1)?.role).toBe("cta");
      expect(template.defaultSlideCount).toBeGreaterThanOrEqual(4);
      expect(template.defaultSlideCount).toBeLessThanOrEqual(8);
      expect(getTikTokSlideshowTemplate(template.id)).toBeDefined();
    }
  });

  it("generates a valid strategy honoring explicit templateId and visualMode", () => {
    const strategy = createTikTokSlideshowStrategy({
      brandName: "BrandForge",
      objective: "Grow organic TikTok reach without filming",
      hook: "4 things nobody tells you about TikTok Photo Mode",
      supportingCopy:
        "Slideshows earn 2x more saves than rushed videos. Lead with one bold hook. Keep every slide scannable.",
      callToAction: "Try BrandForge free",
      templateId: "hook-listicle",
      visualMode: "bold_contrast",
    });

    expect(strategy.templateId).toBe("hook-listicle");
    expect(strategy.visualMode).toBe("bold_contrast");
    expect(strategy.slideCount).toBe(6);
    expect(strategy.slides[0]?.role).toBe("hook");
    expect(strategy.slides[0]?.kicker).toBe("SWIPE →");
    expect(strategy.slides[1]?.kicker).toBe("01");
    expect(strategy.slides.at(-1)?.role).toBe("cta");
    expect(strategy.slides.at(-1)?.message).toContain("Try BrandForge free");
  });

  it("selects smart templates automatically from prompt intent", () => {
    expect(
      selectBestTikTokSlideshowTemplate({
        objective: "POV: you stopped spending 5 hours editing videos",
      }).id,
    ).toBe("pov-storytime");
    expect(
      selectBestTikTokSlideshowTemplate({
        objective: "Myth vs reality about posting daily on TikTok",
      }).id,
    ).toBe("myth-vs-reality");
    expect(
      selectBestTikTokSlideshowTemplate({
        objective: "Before and after automating weekly content",
      }).id,
    ).toBe("before-after");
    expect(
      selectBestTikTokSlideshowTemplate({
        objective: "Quick product walkthrough of our new feature",
        hasProductScreenshots: true,
      }).id,
    ).toBe("product-walkthrough");
  });
});

describe("TikTok slideshow 9:16 renderer", () => {
  const modes: TikTokSlideshowVisualMode[] = [
    "native_tiktok",
    "bold_contrast",
    "product_showcase",
    "branded_editorial",
  ];

  it("renders valid 1080x1920 PNG slides across all 4 visual modes", async () => {
    const samplePhoto = await sharp({
      create: {
        width: 800,
        height: 1200,
        channels: 4,
        background: { r: 45, g: 38, b: 60, alpha: 1 },
      },
    })
      .png()
      .toBuffer();

    for (const visualMode of modes) {
      const rendered = await renderTikTokSlideshowSlide({
        visualMode,
        role: "hook",
        slideNumber: 1,
        totalSlides: 5,
        kicker: "01",
        headline: "4 ways to turn one product URL into a week of TikToks",
        supportingCopy: "Swipe through for the exact workflow.",
        callToAction: "Try it today",
        textPosition: "middle",
        brandName: "BrandForge",
        colors: {
          primary: "#201F29",
          accent: "#FF5C35",
          dark: "#141318",
          light: "#FAF8F5",
        },
        sourceImage: samplePhoto,
      });

      expect(rendered.mimeType).toBe("image/png");
      expect(rendered.width).toBe(1080);
      expect(rendered.height).toBe(1920);
      expect(rendered.bytes.byteLength).toBeGreaterThan(1000);
      const meta = await sharp(Buffer.from(rendered.bytes)).metadata();
      expect(meta.width).toBe(1080);
      expect(meta.height).toBe(1920);
    }
  });
});

describe("Autopilot TikTok slideshow scheduling", () => {
  it("defaults to 1 slideshow/week for 2+ posts/week and respects explicit settings", () => {
    expect(resolveAutopilotTikTokSlideshowsPerWeek({ postsPerWeek: 3 })).toBe(1);
    expect(resolveAutopilotTikTokSlideshowsPerWeek({ postsPerWeek: 1 })).toBe(0);
    expect(
      resolveAutopilotTikTokSlideshowsPerWeek({
        postsPerWeek: 5,
        contentPreferences: { tiktokSlideshowsPerWeek: 2 },
      }),
    ).toBe(2);
    expect(
      resolveAutopilotTikTokSlideshowsPerWeek({
        postsPerWeek: 5,
        contentPreferences: { tiktokSlideshowsPerWeek: 0 },
      }),
    ).toBe(0);
  });

  it("avoids Reel slot indices when choosing slideshow slots", () => {
    const reelSlots = new Set([2]);
    const slideshowSlots = selectTikTokSlideshowSlotIndices({
      totalNewSlots: 5,
      slideshowsToSchedule: 2,
      excludedIndices: reelSlots,
    });
    expect(slideshowSlots.size).toBe(2);
    expect(slideshowSlots.has(2)).toBe(false);
  });

  it("honors a locked template or rotates templates in auto mode", () => {
    expect(
      resolveAutopilotTikTokSlideshowTemplateId({
        contentPreferences: { tiktokSlideshowTemplateId: "pov-storytime" },
      }),
    ).toBe("pov-storytime");
    expect(
      resolveAutopilotTikTokSlideshowTemplateId({
        contentPreferences: { tiktokSlideshowTemplateId: "auto" },
        evidenceType: "PRODUCT",
      }),
    ).toBe("product-walkthrough");
  });
});
