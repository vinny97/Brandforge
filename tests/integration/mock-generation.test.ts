import { describe, expect, it } from "vitest";
import sharp from "sharp";
import {
  MockCreativeImageProvider,
  MockCreativeIntelligenceProvider,
} from "@/lib/ai/providers";
import {
  TemplateStaticCreativeRenderer,
  templateRegistry,
} from "@/lib/rendering/renderer";
import type { Brand } from "@/lib/domain/types";

const brand: Brand = {
  id: "00000000-0000-4000-8000-000000000001",
  workspace_id: "00000000-0000-4000-8000-000000000002",
  name: "Canal Street Coffee",
  website_url: null,
  industry: "Independent coffee shop",
  short_description: "Neighbourhood coffee made for unhurried moments.",
  detailed_description: null,
  target_audience: "Local workers, students and coffee enthusiasts",
  brand_voice: "Friendly and modern",
  visual_style: "Friendly and approachable",
  primary_colour: "#6F4E37",
  secondary_colour: "#F4EDE4",
  accent_colour: "#C45A2D",
  light_background_colour: "#FFFDF9",
  dark_background_colour: "#211A17",
  default_call_to_action: "Drop in today",
  brand_guidelines: null,
  required_phrases: [],
  prohibited_words: [],
  logo_asset_id: null,
  onboarding_status: "COMPLETE",
  updated_at: new Date(0).toISOString(),
};

describe("deterministic mock generation", () => {
  it("runs strategy, image and every exact rendering size without paid APIs", async () => {
    const brief =
      await new MockCreativeIntelligenceProvider().generateCreativeBrief({
        brand,
        objective: "Increase weekday visits",
        offer: "Your 3pm reset, poured.",
      });
    const image = await new MockCreativeImageProvider().generateImage({
      brief,
      format: "INSTAGRAM_SQUARE",
      colours: [brand.primary_colour, brand.accent_colour],
    });
    for (const outputFormat of [
      "INSTAGRAM_SQUARE",
      "INSTAGRAM_PORTRAIT",
      "INSTAGRAM_STORY",
    ] as const) {
      const rendered = await new TemplateStaticCreativeRenderer().render({
        brand,
        brief,
        sourceImage: image.bytes,
        outputFormat,
      });
      const metadata = await sharp(rendered.bytes).metadata();
      expect({ width: metadata.width, height: metadata.height }).toEqual(
        outputFormat === "INSTAGRAM_SQUARE"
          ? { width: 1080, height: 1080 }
          : outputFormat === "INSTAGRAM_PORTRAIT"
            ? { width: 1080, height: 1350 }
            : { width: 1080, height: 1920 },
      );
    }
  }, 20_000);
  it("registers three distinct typed template families", () =>
    expect(Object.keys(templateRegistry)).toEqual([
      "bold-headline",
      "product-spotlight",
      "educational-tip",
    ]));
});
