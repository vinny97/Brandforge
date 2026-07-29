import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { pilotTemplateDefinitions } from "@/lib/templates/pilot-template-definitions";
import { qualifyTemplateDefinition } from "@/lib/templates/qualification";
import { validateCopyForTemplate } from "@/lib/templates/copy-contract";
import { SharpSvgTemplateRendererV2 } from "@/lib/templates/sharp-svg-renderer-v2";

const pilot = pilotTemplateDefinitions[0]!;

describe("pedestal product showcase pilot", () => {
  it("remains a draft and is not part of the production definition list", () => {
    expect(pilot.status).toBe("DRAFT");
    expect(pilot.layout.definitionPath).toBe(
      "lib/templates/pilot-template-definitions.ts",
    );
  });

  it("defines a safe, named product slot and supports square and portrait only", () => {
    expect(pilot.assetSlots).toEqual([
      expect.objectContaining({
        name: "primaryProduct",
        cropMode: "COVER",
        supportsTransparentBackground: true,
      }),
    ]);
    expect(pilot.supportedFormats).toEqual([
      "INSTAGRAM_SQUARE",
      "INSTAGRAM_PORTRAIT",
    ]);
    expect(pilot.layout.textRegions?.map((regions) => regions.format)).toEqual(
      pilot.supportedFormats,
    );
  });

  it("qualifies structurally while preserving its draft source status", () => {
    expect(qualifyTemplateDefinition(pilot).status).toBe("QUALIFIED");
  });

  it("accepts bounded normal copy and rejects copy that exceeds the pilot limits", () => {
    expect(
      validateCopyForTemplate({
        template: pilot,
        copy: { headline: "A daily ritual, refined", cta: "Discover more" },
      }).success,
    ).toBe(true);
    expect(
      validateCopyForTemplate({
        template: pilot,
        copy: {
          headline:
            "A daily ritual designed to be longer than the safe maximum length for this particular product showcase pilot",
          cta: "Discover more",
        },
      }).success,
    ).toBe(false);
  });

  it("measures and wraps the long-copy case inside the portrait safe regions", async () => {
    const image = await sharp({
      create: { width: 1280, height: 1280, channels: 4, background: "#B87333" },
    })
      .png()
      .toBuffer();
    const rendered = await new SharpSvgTemplateRendererV2().render({
      template: { ...pilot, status: "QUALIFIED" },
      format: "INSTAGRAM_PORTRAIT",
      platform: "INSTAGRAM",
      brand: {
        name: "Morrow Rituals",
        primaryColour: "#9A422C",
        accentColour: "#D8A56D",
        backgroundColour: "#241A17",
        foregroundColour: "#FFF8F0",
        headingFont: "Arial",
        bodyFont: "Arial",
      },
      approvedImages: [image],
      copy: {
        headline: "A replenishing ritual for everyday balance",
        supportingText:
          "A concentrated daily serum that layers effortlessly and leaves skin feeling hydrated, comfortable and visibly renewed.",
        cta: "Shop the serum",
      },
    });

    expect(rendered.metadata.textLines.headline.lines.length).toBeGreaterThan(
      1,
    );
    expect(
      Object.values(rendered.metadata.textLines).every(
        (text) => !text.overflow,
      ),
    ).toBe(true);
    expect(rendered.metadata.textBoxes).toBeDefined();
    for (const box of Object.values(rendered.metadata.textBoxes!)) {
      expect(box.width).toBeLessThanOrEqual(box.maximumWidth);
      expect(box.height).toBeLessThanOrEqual(box.maximumHeight);
    }
  });
});
