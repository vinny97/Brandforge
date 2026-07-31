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
