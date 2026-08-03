import { mkdir } from "node:fs/promises";
import path from "node:path";

import sharp from "sharp";

import { pilotTemplateDefinitions } from "../lib/templates/pilot-template-definitions";
import { SharpSvgTemplateRendererV2 } from "../lib/templates/sharp-svg-renderer-v2";

const outputDirectory = path.join(
  process.cwd(),
  "docs/templates/pilot-previews/release-gallery",
);
const outputPath = path.join(outputDirectory, "template-release-gallery.png");
const brand = {
  name: "Harbour Kitchen",
  primaryColour: "#C4552D",
  accentColour: "#F1B879",
  backgroundColour: "#241914",
  foregroundColour: "#FFF7ED",
  headingFont: "Arial",
  bodyFont: "Arial",
};
const ids = [
  "pedestal-product-pilot",
  "benefit-checklist-pilot",
  "menu-product-feature-pilot",
  "seasonal-callout-pilot",
  "offer-callout-pilot",
  "proof-quote-pilot",
  "launch-signal-pilot",
] as const;

async function main() {
  await mkdir(outputDirectory, { recursive: true });
  const product = await sharp({
    create: { width: 1200, height: 1200, channels: 4, background: "#E6A567" },
  })
    .composite([
      {
        input: Buffer.from(
          '<svg width="1200" height="1200" xmlns="http://www.w3.org/2000/svg"><rect x="380" y="160" width="440" height="880" rx="100" fill="#C4552D"/><rect x="435" y="235" width="330" height="330" rx="28" fill="#FFF7ED"/><text x="600" y="415" text-anchor="middle" font-family="Arial" font-size="68" font-weight="700" fill="#241914">HK</text></svg>',
        ),
      },
    ])
    .png()
    .toBuffer();
  const renderer = new SharpSvgTemplateRendererV2();
  const thumbnails = await Promise.all(
    ids.map(async (id) => {
      const template = pilotTemplateDefinitions.find((item) => item.id === id)!;
      const imageTemplate = template.requirements.minImages > 0;
      const rendered = await renderer.render({
        template: { ...template, status: "QUALIFIED" },
        format: "INSTAGRAM_PORTRAIT",
        platform: "INSTAGRAM",
        brand,
        ...(imageTemplate ? { approvedImages: [product] } : {}),
        copy: {
          headline: "A brighter everyday ritual",
          supportingText: "Fresh flavour; Thoughtful details; Made for sharing",
          cta: "Discover today",
          factReferences: [],
        },
      });
      return sharp(rendered.bytes).resize({ width: 300, height: 375 }).png().toBuffer();
    }),
  );
  const columns = 4;
  const rows = Math.ceil(thumbnails.length / columns);
  const sheet = sharp({
    create: {
      width: columns * 320 + 40,
      height: rows * 395 + 40,
      channels: 4,
      background: "#F4F0E8",
    },
  });
  await sheet
    .composite(
      thumbnails.map((input, index) => ({
        input,
        left: 20 + (index % columns) * 320,
        top: 20 + Math.floor(index / columns) * 395,
      })),
    )
    .png()
    .toFile(outputPath);
  console.log(outputPath);
}

await main();
