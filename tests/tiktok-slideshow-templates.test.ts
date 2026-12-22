import { describe, expect, it } from "vitest";
import sharp from "sharp";

import {
  TIKTOK_SLIDESHOW_TEMPLATES,
  getTikTokSlideshowTemplate,
  selectBestTikTokSlideshowTemplate,
} from "@/lib/creatives/tiktok-slideshow/templates";
import { createTikTokSlideshowStrategy } from "@/lib/creatives/tiktok-slideshow/generate-strategy";
import { buildTikTokSlideHtml } from "@/lib/creatives/tiktok-slideshow/html-slide-templates";
import { renderTikTokSlideshowSlide } from "@/lib/creatives/tiktok-slideshow/slide-renderer";
import { enrichTikTokSlideshowWithAiCopy } from "@/lib/creatives/tiktok-slideshow/slide-copywriter";
import {
  resolveAutopilotTikTokSlideshowsPerWeek,
  resolveAutopilotTikTokSlideshowTemplateId,
  selectTikTokSlideshowSlotIndices,
} from "@/lib/creatives/tiktok-slideshow/autopilot-slideshow-service";
import { TIKTOK_SLIDESHOW_VISUAL_MODES } from "@/lib/creatives/tiktok-slideshow/types";

describe("TikTok slideshow templates & strategy", () => {
  it("provides 17 curated Fastlane, Reelbase & Canva-style templates with valid structure", () => {
    expect(TIKTOK_SLIDESHOW_TEMPLATES.length).toBe(17);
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
      templateId: "notes-app-checklist",
      visualMode: "iphone_notes",
    });

    expect(strategy.templateId).toBe("notes-app-checklist");
    expect(strategy.visualMode).toBe("iphone_notes");
    expect(strategy.slideCount).toBe(5);
    expect(strategy.slides[0]?.role).toBe("hook");
    expect(strategy.slides[0]?.kicker).toBe("NOTES");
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

  it("gracefully falls back when AI copywriter has no configured provider", async () => {
    const base = createTikTokSlideshowStrategy({
      brandName: "BrandForge",
      objective: "Share weekly coffee roasting tips",
      templateId: "scrapbook-day-in-life",
    });
    const result = await enrichTikTokSlideshowWithAiCopy({
      strategy: base,
      brandName: "BrandForge",
      objective: "Share weekly coffee roasting tips",
    });
    expect(result.strategy.slideCount).toBe(base.slideCount);
    expect(result.strategy.templateId).toBe("scrapbook-day-in-life");
  });
});

describe("TikTok slideshow 9:16 HTML/CSS templates & renderer", () => {
  it("builds valid 1080x1920 HTML markup for all 15 visual modes", () => {
    expect(TIKTOK_SLIDESHOW_VISUAL_MODES.length).toBe(15);
    for (const visualMode of TIKTOK_SLIDESHOW_VISUAL_MODES) {
      const html = buildTikTokSlideHtml({
        visualMode,
        role: "hook",
        slideNumber: 1,
        totalSlides: 5,
        kicker: "01",
        headline: "5 ways to turn one product photo into a week of TikToks",
        supportingCopy: "Swipe through for the exact workflow.",
        callToAction: "Try it free",
        textPosition: "middle",
        brandName: "BrandForge",
        colors: {
          primary: "#18181B",
          accent: "#EA5837",
          dark: "#141318",
          light: "#FAF8F5",
        },
      });
      expect(html).toContain("<!doctype html>");
      expect(html).toContain("width: 1080px");
      expect(html).toContain("height: 1920px");
      const plainText = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
      expect(plainText).toContain("5 ways to turn one product photo");
    }
  });

  it("renders valid 1080x1920 PNG slides across all 15 visual modes", async () => {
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

    for (const visualMode of TIKTOK_SLIDESHOW_VISUAL_MODES) {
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
          accent: "#EA5837",
          dark: "#141318",
          light: "#FAF8F5",
        },
        sourceImage: samplePhoto,
        preferSharpFallback: true,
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
        contentPreferences: { tiktokSlideshowTemplateId: "notes-app-checklist" },
      }),
    ).toBe("notes-app-checklist");
    expect(
      resolveAutopilotTikTokSlideshowTemplateId({
        contentPreferences: { tiktokSlideshowTemplateId: "auto" },
        evidenceType: "PRODUCT",
      }),
    ).toBe("product-walkthrough");
  });
});
