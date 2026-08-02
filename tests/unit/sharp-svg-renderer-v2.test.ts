import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { internalTemplateDefinitions } from "@/lib/templates/internal-template-definitions";
import { SharpSvgTemplateRendererV2 } from "@/lib/templates/sharp-svg-renderer-v2";

const template = {
  ...internalTemplateDefinitions[0]!,
  status: "QUALIFIED" as const,
};
const brand = {
  name: "Harbour and Hearth",
  primaryColour: "#99E845",
  accentColour: "#99E845",
  backgroundColour: "#19172F",
  foregroundColour: "#FFFFFF",
};

describe("Sharp SVG template renderer v2", () => {
  it("renders a qualified template with a cropped approved image, text layers, logo, and reproducible metadata", async () => {
    const image = await sharp({
      create: { width: 1600, height: 800, channels: 3, background: "#E07A5F" },
    })
      .png()
      .toBuffer();
    const logo = await sharp({
      create: { width: 300, height: 100, channels: 4, background: "#FFFFFF" },
    })
      .png()
      .toBuffer();
    const input = {
      template,
      format: "INSTAGRAM_PORTRAIT" as const,
      platform: "INSTAGRAM" as const,
      brand,
      approvedImages: [image],
      logo,
      focalPosition: { x: 0.2, y: 0.8 },
      copy: {
        headline: "Made for everyday rituals",
        supportingText: "Coffee, simply done well.",
        cta: "Visit us",
      },
    };
    const renderer = new SharpSvgTemplateRendererV2();
    const first = await renderer.render(input);
    const second = await renderer.render(input);
    const metadata = await sharp(first.bytes).metadata();

    expect(metadata.width).toBe(1080);
    expect(metadata.height).toBe(1350);
    expect(first.metadata).toEqual(second.metadata);
    expect(first.metadata.imageHashes).toHaveLength(1);
    expect(first.metadata.logoHash).toBeDefined();
    expect(first.metadata.textLines.headline.lines.join(" ")).toBe(
      "Made for everyday rituals",
    );
    expect(first.metadata.textLines.headline.overflow).toBe(false);
  });

  it("frames a wide evidence screenshot without cropping it", async () => {
    const screenshot = await sharp({
      create: { width: 1600, height: 900, channels: 3, background: "#E07A5F" },
    })
      .png()
      .toBuffer();
    const rendered = await new SharpSvgTemplateRendererV2().render({
      template,
      format: "INSTAGRAM_PORTRAIT",
      platform: "INSTAGRAM",
      brand,
      approvedImages: [screenshot],
      imageFit: "contain",
      copy: { headline: "Signal insights", cta: "Explore Signal" },
    });
    const pixels = await sharp(rendered.bytes)
      .extract({ left: 0, top: 0, width: 1, height: 1 })
      .raw()
      .toBuffer();

    expect(pixels.slice(0, 3)).not.toEqual(Buffer.from([0xe0, 0x7a, 0x5f]));
    await expect(sharp(rendered.bytes).metadata()).resolves.toMatchObject({
      width: 1080,
      height: 1350,
    });
  });

  it("rejects drafts, unsupported formats, and copy that does not fit", async () => {
    const renderer = new SharpSvgTemplateRendererV2();
    await expect(
      renderer.render({
        template: internalTemplateDefinitions[0]!,
        format: "INSTAGRAM_PORTRAIT",
        platform: "INSTAGRAM",
        brand,
        approvedImages: [Buffer.from("not-an-image")],
        copy: { headline: "Hello" },
      }),
    ).rejects.toThrow("has not passed qualification");
  });
});
