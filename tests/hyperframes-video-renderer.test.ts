import { describe, expect, it } from "vitest";
import {
  createVideoCreativeRenderer,
  resolveVideoRenderEngine,
} from "@/lib/brandforge/video/factory";
import { HyperframesVideoCreativeRenderer } from "@/lib/brandforge/video/hyperframes-renderer";
import {
  buildHyperframesAiBrollReelHtml,
  buildHyperframesReelHtml,
} from "@/lib/brandforge/video/hyperframes-templates";
import { RemotionVideoCreativeRenderer } from "@/lib/brandforge/video/renderer";
import { buildReelInputFromScrapedBrand } from "@/lib/brandforge/video/scraped-reel-builder";

describe("HyperFrames video renderer & templates", () => {
  it("defaults to hyperframes and supports explicit remotion fallback", () => {
    expect(resolveVideoRenderEngine(undefined)).toBe("hyperframes");
    expect(resolveVideoRenderEngine("hyperframes")).toBe("hyperframes");
    expect(resolveVideoRenderEngine("remotion")).toBe("remotion");

    expect(createVideoCreativeRenderer("hyperframes")).toBeInstanceOf(
      HyperframesVideoCreativeRenderer,
    );
    expect(createVideoCreativeRenderer("remotion")).toBeInstanceOf(
      RemotionVideoCreativeRenderer,
    );
  });

  it("maps scraped website images and brand profile into a valid ReelInput", () => {
    const input = buildReelInputFromScrapedBrand({
      brandName: "Harbour Coffee",
      logoUrl: "https://harbourcoffee.co.uk/logo.png",
      colours: {
        background: "#FAF9F7",
        foreground: "#18181B",
        accent: "#EA5837",
        secondary: "#52525B",
      },
      scrapedImageUrls: [
        "https://harbourcoffee.co.uk/latte.jpg",
        "not-a-valid-url",
        "https://harbourcoffee.co.uk/pastry.jpg",
      ],
      composition: "product_spotlight",
      motionStyle: "premium",
      beats: [
        { headline: "Roasted this morning.", body: "Single-origin espresso.", durationSeconds: 3 },
        { headline: "Fresh bakes at 8am.", body: "Sourdough & cardamom buns.", durationSeconds: 3 },
        { headline: "Drop in today.", body: "Open until 5pm.", durationSeconds: 3 },
      ],
      callToAction: "Visit Harbour Coffee",
    });

    expect(input.scenes).toHaveLength(3);
    expect(input.scenes[0]?.imageUrl).toBe("https://harbourcoffee.co.uk/latte.jpg");
    expect(input.scenes[1]?.imageUrl).toBe("https://harbourcoffee.co.uk/pastry.jpg");
    expect(input.scenes[2]?.imageUrl).toBe("https://harbourcoffee.co.uk/latte.jpg");
    expect(input.fps).toBe(30);
  });

  it("builds valid 1080x1920 HyperFrames HTML with GSAP timeline and XSS escaping", () => {
    const input = buildReelInputFromScrapedBrand({
      brandName: 'Oak & <Script>"Bakery"',
      scrapedImageUrls: ["https://example.com/photo.jpg"],
      composition: "three_quick_tips",
      motionStyle: "bold",
      beats: [
        { headline: "Fresh daily <tag>", body: "Warm out of the oven", durationSeconds: 3 },
        { headline: "Order ahead", body: "Skip the queue", durationSeconds: 3 },
      ],
      callToAction: "Book now",
    });

    const html = buildHyperframesReelHtml(input, {
      logoSrc: null,
      sceneImageSrcs: ["assets/scene-0.jpg", "assets/scene-1.jpg"],
      audioSrc: null,
    });

    expect(html).toContain('data-composition-id="main"');
    expect(html).toContain('data-width="1080"');
    expect(html).toContain('data-height="1920"');
    expect(html).toContain('data-duration="6"');
    expect(html).toContain('window.__timelines["main"] = tl;');
    expect(html).toContain("Tip 01");
    expect(html).toContain("assets/scene-0.jpg");
    expect(html).not.toContain("<Script>");
    expect(html).toContain("&lt;Script&gt;");
  });

  it("builds hybrid AI B-roll HTML compositing text/CTA over muted background video", () => {
    const html = buildHyperframesAiBrollReelHtml(
      {
        clipUrl: "https://cdn.example.com/clip.mp4",
        durationSeconds: 5,
        fps: 30,
        brandName: "Harbour Coffee",
        headline: "Morning pours, ready from 7am.",
        callToAction: "See the menu",
        primaryColour: "#18181B",
        accentColour: "#EA5837",
      },
      { clipSrc: "assets/broll.mp4" },
    );

    expect(html).toContain('src="assets/broll.mp4"');
    expect(html).toContain("muted");
    expect(html).toContain("Harbour Coffee");
    expect(html).toContain("Morning pours, ready from 7am.");
    expect(html).toContain("See the menu");
    expect(html).toContain('data-duration="5"');
  });
});
