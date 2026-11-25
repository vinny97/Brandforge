import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import sharp from "sharp";

import {
  analyzeCreativeImage,
  renderSocialCreative,
  type HtmlSocialRenderInput,
} from "../lib/creatives/html-renderer/html-social-renderer";

const root = process.cwd();
const outputRoot = path.join(
  root,
  "test/gallery/html-renderer/layered-composition-engine",
);
const sourceAssets = [
  "/private/tmp/vidrate-grape.webp",
  "/private/tmp/vidrate-flavours.webp",
] as const;

const brand = {
  name: "vidrate",
  showMark: false,
  primaryColor: "#393752",
  secondaryColor: "#B8E2F8",
  accentColor: "#70C0A5",
  headingFontFamily:
    '"New York", Iowan Old Style, Apple Garamond, Baskerville, "Times New Roman", serif',
  bodyFontFamily: '"Arial Narrow", Helvetica, Arial, sans-serif',
};

function dataUrl(bytes: Buffer) {
  return `data:image/webp;base64,${bytes.toString("base64")}`;
}

async function main() {
  await mkdir(outputRoot, { recursive: true });
  const images = await Promise.all(
    sourceAssets.map((asset) => readFile(asset)),
  );
  const analyses = await Promise.all(images.map(analyzeCreativeImage));
  const definitions: Array<{
    id: string;
    assetIndex: number;
    input: Omit<HtmlSocialRenderInput, "assets">;
  }> = [
    {
      id: "01-cinematic-bottom",
      assetIndex: 0,
      input: {
        width: 1080,
        height: 1350,
        templateId: "full-bleed-bottom-left-01",
        content: {
          eyebrow: "Tropical",
          headline: "Hydration, wherever the day goes.",
        },
        brand,
      },
    },
    {
      id: "02-editorial-top",
      assetIndex: 1,
      input: {
        width: 1080,
        height: 1350,
        templateId: "full-bleed-top-left-01",
        content: { headline: "Ten flavours. One question: which first?" },
        brand,
      },
    },
    {
      id: "03-centered-question",
      assetIndex: 1,
      input: {
        width: 1080,
        height: 1350,
        templateId: "full-bleed-centered-01",
        content: { headline: "What’s in your bottle today?" },
        brand,
      },
    },
    {
      id: "04-glass-educational",
      assetIndex: 0,
      input: {
        width: 1080,
        height: 1350,
        templateId: "floating-glass-panel-01",
        content: {
          eyebrow: "Inside the sachet",
          headline: "Hydration that does more",
          body: "Zero sugar, added vitamins and electrolytes — made to mix with water.",
        },
        brand,
      },
    },
  ];

  const report = [];
  for (const definition of definitions) {
    const image = images[definition.assetIndex];
    const analysis = analyses[definition.assetIndex];
    const outputPath = path.join(outputRoot, `${definition.id}.png`);
    const result = await renderSocialCreative(
      {
        ...definition.input,
        assets: {
          heroImage: dataUrl(image),
          heroPosition: analysis.suggestedObjectPosition,
        },
        composition:
          definition.input.templateId === "full-bleed-centered-01"
            ? undefined
            : {
                textPosition: analysis.suggestedTextPosition,
                textColor: analysis.suggestedTextColor,
                contrastTreatment: analysis.suggestedContrastTreatment,
              },
      },
      outputPath,
    );
    if (!result.success) throw new Error(`${definition.id}: ${result.error}`);
    report.push({
      id: definition.id,
      templateId: definition.input.templateId,
      sourceAsset: sourceAssets[definition.assetIndex],
      analysis,
      outputPath,
      renderTimeMs: result.renderTimeMs,
      qa: result.qa,
    });
  }

  const cards = await Promise.all(
    report.map((item) =>
      sharp(item.outputPath)
        .resize(324, 405, { fit: "cover" })
        .png()
        .toBuffer(),
    ),
  );
  await sharp({
    create: { width: 700, height: 860, channels: 4, background: "#efefef" },
  })
    .composite(
      cards.map((input, index) => ({
        input,
        left: index % 2 === 0 ? 18 : 358,
        top: index < 2 ? 18 : 437,
      })),
    )
    .png()
    .toFile(path.join(outputRoot, "contact-sheet.png"));
  await writeFile(
    path.join(outputRoot, "report.json"),
    JSON.stringify({ generatedAt: new Date().toISOString(), report }, null, 2),
  );
  console.log(`Validated ${report.length} compositions in ${outputRoot}`);
}

void main();
