import { describe, expect, it } from "vitest";
import sharp from "sharp";

import {
  editorialPhotoHeadlineHtml,
  conversationMomentHtml,
  photoFirstContextHtml,
  photoOnlyHtml,
  simpleEducationalHtml,
  fullBleedOverlayHtml,
  analyzeCreativeImage,
  renderSocialCreative,
  selectOverlayComposition,
  processNotesHtml,
  typographyEditorialHtml,
} from "@/lib/creatives/html-renderer/html-social-renderer";

describe("HTML social renderer template", () => {
  it("creates an organic-social document with responsive typography and no fixed text coordinates", () => {
    const html = editorialPhotoHeadlineHtml({
      width: 1080,
      height: 1350,
      templateId: "editorial-photo-headline-01",
      content: {
        headline:
          "Why your customers remember useful content more than constant promotions",
        eyebrow: "Content strategy",
      },
      brand: { name: "BrandForge" },
      assets: {},
    });
    expect(html).toContain("text-wrap: balance");
    expect(html).toContain("object-fit: cover");
    expect(html).toContain("Why your customers remember useful content");
    expect(html).toContain("BrandForge");
    expect(html).not.toContain("<svg");
  });

  it("supports a photo-first organic context layout with one brand mark", () => {
    const html = photoFirstContextHtml({
      width: 1080,
      height: 1350,
      templateId: "photo-first-context-01",
      content: { headline: "Which one are you choosing first?" },
      brand: { name: "Sweet Affaire" },
      assets: { heroImage: "data:image/png;base64,fixture" },
    });
    expect(html).toContain("grid-template-rows: minmax(0, 1.72fr)");
    expect(html).toContain("Which one are you choosing first?");
    expect(html.match(/Sweet Affaire/g)).toHaveLength(1);
  });

  it("supports a true photo-only post without requiring a headline", () => {
    const html = photoOnlyHtml({
      width: 1080,
      height: 1350,
      templateId: "photo-only-01",
      content: {},
      brand: { name: "Sweet Affaire" },
      assets: { heroImage: "data:image/png;base64,fixture" },
    });
    expect(html).toContain(
      ".photo-only .hero-frame { width: 100%; height: 100%; }",
    );
    expect(html).not.toContain('data-testid="headline"');
  });

  it("keeps the educational route constrained to supplied factual copy", () => {
    const html = simpleEducationalHtml({
      width: 1080,
      height: 1350,
      templateId: "simple-educational-01",
      content: {
        headline: "Crepes, cakes and sundaes",
        body: "A dessert restaurant in Milton Keynes.",
      },
      brand: { name: "Sweet Affaire" },
      assets: {},
    });
    expect(html).toContain("Crepes, cakes and sundaes");
    expect(html).not.toContain("testimonial");
  });

  it("supports an organic conversational moment without promotion language", () => {
    const html = conversationMomentHtml({
      width: 1080,
      height: 1350,
      templateId: "conversation-moment-01",
      content: { headline: "Which one are you choosing first?" },
      brand: { name: "Sweet Affaire" },
      assets: {},
    });
    expect(html).toContain("Which one are you choosing first?");
    expect(html).toContain(".conversation-moment");
    expect(html).not.toContain("Buy now");
  });

  it("places text directly over a full-bleed image without reserving a caption rail", () => {
    const html = fullBleedOverlayHtml({
      width: 1080,
      height: 1350,
      templateId: "full-bleed-bottom-left-01",
      content: { headline: "Friday calls for something fresh" },
      brand: { name: "Neighbourhood Kitchen", showMark: false },
      assets: { heroImage: "data:image/png;base64,fixture" },
    });
    expect(html).toContain(
      ".hero-frame, .contrast-layer { position: absolute; inset: 0;",
    );
    expect(html).toContain("position-bottom-left");
    expect(html).toContain("contrast-dark-gradient");
    expect(html).not.toContain('data-testid="brand"');
    expect(html).not.toContain("grid-template-rows");
  });

  it("supports genuinely different overlay compositions from one renderer", () => {
    const base = {
      width: 1080,
      height: 1350,
      content: { headline: "A calmer way to plan your week" },
      brand: { name: "Example", showMark: false },
      assets: { heroImage: "data:image/png;base64,fixture" },
    } as const;
    const top = fullBleedOverlayHtml({
      ...base,
      templateId: "full-bleed-top-left-01",
    });
    const center = fullBleedOverlayHtml({
      ...base,
      templateId: "full-bleed-centered-01",
    });
    const glass = fullBleedOverlayHtml({
      ...base,
      templateId: "floating-glass-panel-01",
    });
    expect(top).toContain("editorial-top position-top-left");
    expect(center).toContain("centered-moment position-center");
    expect(glass).toContain("floating-panel position-bottom-right");
  });

  it("analyses the image and chooses the quieter corner for copy", async () => {
    const quiet = await sharp({
      create: { width: 180, height: 225, channels: 3, background: "#171717" },
    })
      .png()
      .toBuffer();
    const noisy = await sharp({
      create: { width: 90, height: 225, channels: 3, background: "#ffffff" },
    })
      .composite([
        {
          input: Buffer.from(
            `<svg width="90" height="225"><pattern id="p" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="4" height="4" fill="#f00"/><rect x="4" y="4" width="4" height="4" fill="#00f"/></pattern><rect width="100%" height="100%" fill="url(#p)"/></svg>`,
          ),
        },
      ])
      .png()
      .toBuffer();
    const image = await sharp(quiet)
      .composite([{ input: noisy, left: 90, top: 0 }])
      .png()
      .toBuffer();
    const analysis = await analyzeCreativeImage(image);
    expect(analysis.suggestedTextPosition).toMatch(/left$/);
    expect(analysis.suggestedTextColor).toBe("light");
    expect(analysis.focalPoint.x).toBeGreaterThan(0.45);
    expect(analysis.estimatedProtectedRegions[0]?.source).toBe(
      "local-saliency",
    );
  });

  it("varies compositions by purpose and recent feed history", () => {
    expect(
      selectOverlayComposition({
        purpose: "educational",
        body: "Useful detail",
      }),
    ).toBe("floating-glass-panel-01");
    expect(
      selectOverlayComposition({
        purpose: "engagement",
        headline: "Which would you choose?",
        recentlyUsed: ["full-bleed-centered-01"],
      }),
    ).toBe("full-bleed-bottom-left-01");
  });

  it("allows an organic image post to intentionally omit visible branding", async () => {
    const result = await renderSocialCreative(
      {
        width: 1080,
        height: 1350,
        templateId: "full-bleed-centered-01",
        content: { headline: "Which would you choose?" },
        brand: { name: "Example", showMark: false },
        assets: { heroImage: "data:image/png;base64,fixture" },
      },
      "/tmp/not-written.png",
      {
        rasterize: async () => ({
          heroLoaded: true,
          logoOrBrandRendered: false,
          headlineRendered: true,
          criticalElementsWithinCanvas: true,
          readableTypography: true,
          textElementsWithinCanvas: true,
          contentOverflow: false,
          browserErrors: [],
        }),
      },
    );
    expect(result.success).toBe(true);
  });

  it("renders a polished text-led fallback without inventing an image", () => {
    const html = typographyEditorialHtml({
      width: 1080,
      height: 1350,
      templateId: "typography-editorial-01",
      content: {
        eyebrow: "Worth knowing",
        headline: "Replace the paper, keep the cover",
        body: "Paper inserts can be replaced while keeping the original notebook cover.",
      },
      brand: { name: "Field Notes Supply" },
      assets: {},
    });
    expect(html).toContain("Replace the paper, keep the cover");
    expect(html).toContain("Field Notes Supply");
    expect(html).toContain('data-testid="hero-fallback"');
    expect(html).not.toContain("<img");
  });

  it("renders process evidence as separate HTML cards", () => {
    const html = processNotesHtml({
      width: 1080,
      height: 1350,
      templateId: "process-notes-01",
      content: {
        headline: "What happens at your appointment",
        points: [
          "Talk through your goals",
          "Assess your hair",
          "Choose a treatment",
        ],
      },
      brand: { name: "Willow & Sage Studio" },
      assets: {},
    });
    expect(html).toContain("Talk through your goals");
    expect(html).toContain("Assess your hair");
    expect(html).toContain("Choose a treatment");
    expect(html.match(/class="note"/g)).toHaveLength(3);
  });
});
