import { describe, expect, it } from "vitest";

import { buildTikTokSlideHtml } from "@/lib/creatives/tiktok-slideshow/html-slide-templates";
import { buildHyperframesAiBrollReelHtml } from "@/lib/brandforge/video/hyperframes-templates";
import { aiVideoReelInputSchema } from "@/lib/brandforge/video/ai-video-reel";
import {
  BUILT_IN_STUDIO_TEMPLATES,
  filterStudioTemplates,
  getStudioTemplateBySlug,
} from "@/lib/studio/templates";
import { buildStaticAdHtml } from "@/lib/studio/static-ad-html";
import { buildVideoOverlayHtml } from "@/lib/studio/video-overlay-html";

describe("Unified Studio template registry", () => {
  it("exposes 37 built-in templates across all 4 formats", () => {
    expect(BUILT_IN_STUDIO_TEMPLATES.length).toBe(37);
    const slideshows = filterStudioTemplates(BUILT_IN_STUDIO_TEMPLATES, {
      kind: "SLIDESHOW",
    });
    const videos = filterStudioTemplates(BUILT_IN_STUDIO_TEMPLATES, {
      kind: "VIDEO_OVERLAY",
    });
    const staticAds = filterStudioTemplates(BUILT_IN_STUDIO_TEMPLATES, {
      kind: "STATIC_AD",
    });
    const aiUgc = filterStudioTemplates(BUILT_IN_STUDIO_TEMPLATES, {
      kind: "AI_UGC",
    });

    expect(slideshows.length).toBe(17);
    expect(videos.length).toBe(9);
    expect(staticAds.length).toBe(7);
    expect(aiUgc.length).toBe(4);
  });

  it("resolves templates by slug and filters by plain-English category", () => {
    const cuttingFruit = getStudioTemplateBySlug("video-cutting-fruit");
    expect(cuttingFruit?.kind).toBe("VIDEO_OVERLAY");
    expect(cuttingFruit?.name).toBe("Cutting Fruit");

    const usVsThem = getStudioTemplateBySlug("static-us-vs-them");
    expect(usVsThem?.kind).toBe("STATIC_AD");

    const videoHooks = filterStudioTemplates(BUILT_IN_STUDIO_TEMPLATES, {
      category: "video_hooks",
    });
    expect(videoHooks.length).toBeGreaterThanOrEqual(5);
  });

  it("is 100% plain JSON-serializable for Next.js Server-to-Client props", () => {
    const assertNoFunctions = (value: unknown, path = "root"): void => {
      expect(typeof value, `Function found at ${path}`).not.toBe("function");
      if (Array.isArray(value)) {
        value.forEach((item, idx) => assertNoFunctions(item, `${path}[${idx}]`));
      } else if (value && typeof value === "object") {
        for (const [key, entry] of Object.entries(value)) {
          assertNoFunctions(entry, `${path}.${key}`);
        }
      }
    };

    assertNoFunctions(BUILT_IN_STUDIO_TEMPLATES);
    expect(JSON.parse(JSON.stringify(BUILT_IN_STUDIO_TEMPLATES))).toHaveLength(
      BUILT_IN_STUDIO_TEMPLATES.length,
    );
  });
});

describe("Studio Video + TikTok Text Overlay & Static Ad renderers", () => {
  it("renders all 3 native TikTok overlay styles with TikTok Sans", () => {
    for (const overlayStyle of [
      "classic_outline",
      "white_box",
      "subtitle_pill",
    ] as const) {
      const html = buildVideoOverlayHtml({
        overlayStyle,
        overlayText:
          "i used to spend hours editing posts until i switched to BrandForge",
        brandName: "BrandForge",
        sceneLabel: "Anyone",
        durationSeconds: 15,
        audioMode: "ambient",
        palette: {
          bgFrom: "#3D2B1F",
          bgVia: "#6E4B2E",
          bgTo: "#241912",
          accent: "#F5C451",
        },
      });
      expect(html).toContain("TikTok Sans");
      expect(html).toContain("width: 1080px");
      expect(html).toContain("height: 1920px");
      expect(html).toContain("switched to");
    }
  });

  it("renders all 4 static ad layouts in 4:5 and 9:16", () => {
    for (const layoutKey of [
      "us_vs_them",
      "product_callouts",
      "review_card",
      "bold_offer",
    ] as const) {
      const html45 = buildStaticAdHtml({
        layoutKey,
        aspectRatio: "4:5",
        brandName: "BrandForge",
        badge: "FEATURED",
        headline: "The easier way to post daily",
        subheadline: "Zero guesswork for small businesses.",
        bullets: ["Fast setup", "Consistent look", "Ready to schedule"],
        cta: "Try BrandForge",
        accentColor: "#EA5837",
      });
      expect(html45).toContain("height: 1350px");
      expect(html45).toContain("The easier way to post daily");

      const html916 = buildStaticAdHtml({
        layoutKey,
        aspectRatio: "9:16",
        brandName: "BrandForge",
        badge: "FEATURED",
        headline: "The easier way to post daily",
        subheadline: "Zero guesswork.",
        bullets: ["Fast setup"],
        cta: "Try BrandForge",
        accentColor: "#EA5837",
      });
      expect(html916).toContain("height: 1920px");
    }
  });

  it("supports TikTok native overlay styles in HyperFrames AI B-roll HTML and 4:5 slide export", () => {
    const parsed = aiVideoReelInputSchema.parse({
      clipUrl: "https://example.com/cutting-fruit.mp4",
      durationSeconds: 15,
      fps: 30,
      brandName: "BrandForge",
      headline: "i switched last week and never looked back",
      callToAction: "Try BrandForge",
      primaryColour: "#18181B",
      accentColour: "#EA5837",
      overlayStyle: "classic_outline",
    });
    const reelHtml = buildHyperframesAiBrollReelHtml(parsed);
    expect(reelHtml).toContain("tt-outline");
    expect(reelHtml).toContain("never looked back");

    const igSlideHtml = buildTikTokSlideHtml({
      visualMode: "tiktok_white_box",
      role: "hook",
      slideNumber: 1,
      totalSlides: 5,
      headline: "habit apps when you miss one day:",
      textPosition: "middle",
      brandName: "BrandForge",
      aspectRatio: "4:5",
      colors: {
        primary: "#18181B",
        accent: "#EA5837",
        dark: "#141318",
        light: "#FAF9F7",
      },
    });
    expect(igSlideHtml).toContain("height: 1350px");
    expect(igSlideHtml).toContain("TikTok Sans");
  });
});
