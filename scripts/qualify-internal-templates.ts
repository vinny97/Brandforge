import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import sharp from "sharp";

import { internalTemplateDefinitions } from "../lib/templates/internal-template-definitions";
import {
  qualifiedDefinitions,
  qualifyTemplateDefinitions,
  renderQualificationPreview,
} from "../lib/templates/qualification";

const outputDirectory = path.resolve(process.cwd(), "out/template-qualification");
const previewWidth = 270;
const previewHeight = 338;
const columns = 4;

async function main() {
  const report = qualifyTemplateDefinitions(internalTemplateDefinitions);
  const definitions = qualifiedDefinitions(internalTemplateDefinitions, report);
  const previews = await Promise.all(
    definitions.map(async (definition) => ({
      definition,
      image: await sharp(await renderQualificationPreview(definition))
        .resize(previewWidth, previewHeight)
        .png()
        .toBuffer(),
    })),
  );
  const rows = Math.max(1, Math.ceil(previews.length / columns));
  const sheet = sharp({
    create: {
      width: columns * previewWidth,
      height: rows * previewHeight,
      channels: 4,
      background: "#101010",
    },
  }).composite(
    previews.map(({ image }, index) => ({
      input: image,
      left: (index % columns) * previewWidth,
      top: Math.floor(index / columns) * previewHeight,
    })),
  );
  await mkdir(outputDirectory, { recursive: true });
  await Promise.all([
    writeFile(path.join(outputDirectory, "report.json"), `${JSON.stringify(report, null, 2)}\n`),
    sheet.jpeg({ quality: 88, mozjpeg: true }).toFile(path.join(outputDirectory, "contact-sheet.jpg")),
  ]);
  console.log(`Qualified ${report.qualifiedTemplateIds.length} internal templates.`);
  console.log(`Report: ${path.join(outputDirectory, "report.json")}`);
  console.log(`Contact sheet: ${path.join(outputDirectory, "contact-sheet.jpg")}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
