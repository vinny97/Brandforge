import { describe, expect, it } from "vitest";
import { normalizeVisionLayersToSchema } from "@/lib/templates/vision-blueprint-converter";

describe("vision-blueprint-converter", () => {
  it("normalizes and validates raw Vision LLM layers into stored_layered schema", () => {
    const schema = normalizeVisionLayersToSchema({
      variant: "WARM",
      safeMarginRatio: 0.05,
      rawLayers: [
        {
          kind: "SHAPE",
          elementKey: "bg-1",
          name: "Paper Canvas",
          semanticRole: "BACKGROUND",
          rect: { x: 0, y: 0, width: 1.2, height: 1 },
          shapeType: "RECTANGLE",
          fillColourToken: "brand.background",
        },
        {
          kind: "IMAGE",
          elementKey: "Product Photo!",
          name: "Hero Product",
          semanticRole: "PRODUCT_IMAGE",
          slot: "primaryPhoto",
          rect: { x: 0.08, y: 0.3, width: 0.84, height: 0.52 },
          fit: "COVER",
          clipShape: "ROUNDED_RECTANGLE",
        },
        {
          kind: "TEXT",
          elementKey: "Headline Main",
          name: "Main Headline",
          semanticRole: "HEADLINE",
          slot: "headline",
          rect: { x: 0.08, y: 0.08, width: 0.84, height: 0.16 },
          fontSizeRatio: 0.068,
          minFontSizeRatio: 0.045,
          weight: 700,
          colourToken: "brand.foreground",
        },
        {
          kind: "TEXT",
          elementKey: "ctaButton",
          name: "CTA Button",
          semanticRole: "CTA",
          slot: "cta",
          rect: { x: 0.08, y: 0.86, width: 0.42, height: 0.07 },
          fontSizeRatio: 0.028,
          minFontSizeRatio: 0.02,
          weight: 700,
          alignment: "CENTER",
          verticalAlignment: "CENTER",
          colourToken: "fixed.white",
          backgroundColourToken: "brand.primary",
        },
      ],
    });

    expect(schema.rendererKey).toBe("stored_layered");
    expect(schema.layers).toHaveLength(4);
    expect(schema.layers[0].rect.width).toBe(1);
    expect(schema.layers.some((l) => l.kind === "IMAGE" && l.slot === "primaryPhoto")).toBe(true);
    expect(schema.layers.some((l) => l.kind === "TEXT" && l.slot === "headline")).toBe(true);
  });
});
