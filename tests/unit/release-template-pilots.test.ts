import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { pilotTemplateDefinitions } from "@/lib/templates/pilot-template-definitions";
import { qualifyTemplateDefinition } from "@/lib/templates/qualification";
import { SharpSvgTemplateRendererV2 } from "@/lib/templates/sharp-svg-renderer-v2";

const brand = {
  name: "Harbour Kitchen",
  primaryColour: "#C4552D",
  accentColour: "#F1B879",
  backgroundColour: "#241914",
  foregroundColour: "#FFF7ED",
  headingFont: "Arial",
  bodyFont: "Arial",
};

describe("release pilot families", () => {
  it("qualifies the seasonal and offer variants", () => {
    for (const id of [
      "seasonal-callout-pilot",
      "offer-callout-pilot",
      "proof-quote-pilot",
      "launch-signal-pilot",
    ]) {
      const template = pilotTemplateDefinitions.find((item) => item.id === id)!;
      expect(qualifyTemplateDefinition(template).status).toBe("QUALIFIED");
    }
  });

  it("renders both image and no-image variants with fitted copy", async () => {
    const image = await sharp({
      create: { width: 1000, height: 1000, channels: 4, background: "#E6A567" },
    })
      .png()
      .toBuffer();
    const seasonal = pilotTemplateDefinitions.find(
      (item) => item.id === "seasonal-callout-pilot",
    )!;
    const offer = pilotTemplateDefinitions.find(
      (item) => item.id === "offer-callout-pilot",
    )!;
    const proof = pilotTemplateDefinitions.find(
      (item) => item.id === "proof-quote-pilot",
    )!;
    const launch = pilotTemplateDefinitions.find(
      (item) => item.id === "launch-signal-pilot",
    )!;
    const common = {
      format: "INSTAGRAM_SQUARE" as const,
      platform: "INSTAGRAM" as const,
      brand,
      copy: {
        headline: "A brighter seasonal moment",
        supportingText: "Fresh flavour; Limited availability; Made for sharing",
        cta: "Discover today",
        factReferences: [],
      },
    };
    const renderer = new SharpSvgTemplateRendererV2();
    const [seasonalResult, offerResult, proofResult, launchResult] =
      await Promise.all([
        renderer.render({
          ...common,
          template: { ...seasonal, status: "QUALIFIED" },
          approvedImages: [image],
        }),
        renderer.render({
          ...common,
          template: { ...offer, status: "QUALIFIED" },
        }),
        renderer.render({
          ...common,
          template: { ...proof, status: "QUALIFIED" },
        }),
        renderer.render({
          ...common,
          template: { ...launch, status: "QUALIFIED" },
          approvedImages: [image],
        }),
      ]);
    expect(seasonalResult.metadata.imageHashes).toHaveLength(1);
    expect(offerResult.metadata.imageHashes).toHaveLength(0);
    expect(proofResult.metadata.imageHashes).toHaveLength(0);
    expect(launchResult.metadata.imageHashes).toHaveLength(1);
    expect(
      Object.values(offerResult.metadata.textLines).every(
        (item) => !item.overflow,
      ),
    ).toBe(true);
  });
});
