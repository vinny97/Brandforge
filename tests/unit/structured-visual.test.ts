import sharp from "sharp";
import { describe, expect, it } from "vitest";
import {
  renderStructuredVisual,
  structuredVisualSchema,
} from "@/lib/creatives/structured";

const brand = {
  primaryColour: "#312E81",
  accentColour: "#A3E635",
  backgroundColour: "#111827",
  foregroundColour: "#FFFFFF",
};

describe("structured visual MVP", () => {
  it("validates bounded checklist content and renders a platform-sized PNG", async () => {
    const visual = structuredVisualSchema.parse({
      type: "checklist",
      headline: "Launch checklist",
      items: ["Set a clear goal", "Choose a truthful visual"],
      cta: "Plan your next post",
    });
    const rendered = await renderStructuredVisual({
      visual,
      brand,
      format: "INSTAGRAM_SQUARE",
    });
    expect(await sharp(rendered.bytes).metadata()).toMatchObject({
      width: 1080,
      height: 1080,
      format: "png",
    });
  });

  it("keeps a darkened supporting image behind structured content", async () => {
    const backgroundImage = await sharp({
      create: {
        width: 40,
        height: 40,
        channels: 3,
        background: "#ff3b30",
      },
    })
      .png()
      .toBuffer();
    const rendered = await renderStructuredVisual({
      visual: {
        type: "checklist",
        headline: "Launch checklist",
        items: ["Set a clear goal", "Choose a truthful visual"],
      },
      brand,
      format: "INSTAGRAM_SQUARE",
      backgroundImage,
    });
    expect(rendered.backgroundImageUsed).toBe(true);
    const pixel = await sharp(rendered.bytes).raw().toBuffer();
    // The original bright red image is deliberately darkened, while remaining
    // visible beneath the legible structured copy.
    expect(pixel[0]).toBeGreaterThan(pixel[1]);
    expect(pixel[0]).toBeLessThan(255);
  });

  it("rejects free-form comparison content beyond a bounded column", () => {
    expect(() =>
      structuredVisualSchema.parse({
        type: "comparison",
        headline: "Compare",
        left: {
          label: "Before",
          points: ["one", "two", "three", "four", "five", "six"],
        },
        right: { label: "After", points: ["one"] },
      }),
    ).toThrow();
  });
});
