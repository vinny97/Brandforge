import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { resolvePedestalTemplateLayout } from "@/lib/creative-editor/pedestal-resolver";
import { pilotTemplateDefinitions } from "@/lib/templates/pilot-template-definitions";
import { qualifyTemplateDefinition } from "@/lib/templates/qualification";
import { SharpSvgTemplateRendererV2 } from "@/lib/templates/sharp-svg-renderer-v2";

const pilot = pilotTemplateDefinitions.find(
  (template) => template.id === "menu-product-feature-pilot",
)!;
const brand = {
  name: "Harbour Kitchen",
  primaryColour: "#C4552D",
  accentColour: "#F1B879",
  backgroundColour: "#241914",
  foregroundColour: "#FFF7ED",
  headingFont: "Arial",
  bodyFont: "Arial",
};

describe("menu or product feature pilot", () => {
  it("qualifies and exposes a movable, replaceable product object", async () => {
    expect(qualifyTemplateDefinition(pilot).status).toBe("QUALIFIED");
    const layout = await resolvePedestalTemplateLayout({
      templateId: pilot.id,
      templateVersion: 1,
      format: "INSTAGRAM_SQUARE",
      platform: "INSTAGRAM",
      selectedAsset: {
        id: "00000000-0000-0000-0000-000000000000",
        width: 1000,
        height: 1000,
      },
      copy: {
        headline: "Seasonal citrus bowl",
        supportingText: "Bright, fresh and made to order",
        cta: "Order today",
        factReferences: [],
      },
      brand: {
        ...brand,
        headingFontToken: "system-arial",
        bodyFontToken: "system-arial",
      },
    });
    const product = layout.layers.find(
      (layer) => layer.binding.templateElementKey === "primaryProduct",
    );
    expect(product?.constraints).toMatchObject({
      movable: true,
      resizable: true,
      replaceable: true,
    });
  });

  it("renders a product image with fitted editable copy", async () => {
    const image = await sharp({
      create: { width: 1000, height: 1000, channels: 4, background: "#E6A567" },
    })
      .png()
      .toBuffer();
    const rendered = await new SharpSvgTemplateRendererV2().render({
      template: { ...pilot, status: "QUALIFIED" },
      format: "INSTAGRAM_PORTRAIT",
      platform: "INSTAGRAM",
      brand,
      approvedImages: [image],
      copy: {
        headline: "Seasonal citrus bowl",
        supportingText: "Bright, fresh and made to order",
        cta: "Order today",
        factReferences: [],
      },
    });
    expect(rendered.metadata.templateId).toBe(pilot.id);
    expect(
      Object.values(rendered.metadata.textLines).every(
        (text) => !text.overflow,
      ),
    ).toBe(true);
  });
});
