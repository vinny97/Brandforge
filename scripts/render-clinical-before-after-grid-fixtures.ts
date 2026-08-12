import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import sharp from "sharp";

import {
  clinicalBeforeAfterGridImport,
  qaClinicalBeforeAfterGrid,
  renderClinicalBeforeAfterGrid,
} from "../lib/templates/imported/clinical-before-after-grid";

const root = process.cwd();
const referencePath = path.join(
  root,
  "ad-templates-organized/before-after/imgi_159_uyd0y0hd1ph1ds.jpg",
);
const galleryPath = path.join(root, "test/gallery/clinical-before-after-grid");

async function cropReference(
  left: number,
  top: number,
  width: number,
  height: number,
) {
  return sharp(await readFile(referencePath))
    .extract({ left, top, width, height })
    .png()
    .toBuffer();
}

async function main() {
  await mkdir(galleryPath, { recursive: true });
  const [product, before, after] = await Promise.all([
    cropReference(172, 152, 182, 200),
    cropReference(172, 368, 184, 240),
    cropReference(366, 368, 184, 240),
  ]);
  const landscapeProduct = await sharp(
    await readFile(
      path.join(
        root,
        "ad-templates-organized/food-drink/imgi_15_24cz71gpb6pjjw.jpg",
      ),
    ),
  )
    .resize(900, 420, { fit: "cover" })
    .png()
    .toBuffer();
  const wideBefore = await sharp(before)
    .resize(900, 360, { fit: "cover" })
    .png()
    .toBuffer();
  const tallAfter = await sharp(after)
    .resize(360, 900, { fit: "cover" })
    .png()
    .toBuffer();
  const fixtures = [
    {
      name: "reference-like",
      slots: {
        headline: "Secret Hair Hack",
        body_text:
          "A trichologist-developed system for your healthiest hair yet.",
        product_image: product,
        before_image: before,
        after_image: after,
        system_label: "your system",
        before_label: "before",
        after_label: "after",
        graphic_overlay_color: "#3E74A6",
      },
    },
    {
      name: "long-copy",
      slots: {
        headline: "Clinical proof for hair that looks healthier every day",
        body_text:
          "A dermatologist-guided cleanse and conditioning routine designed to support balanced-looking hair from wash day onward.",
        product_image: product,
        before_image: before,
        after_image: after,
        system_label: "clinical care",
        before_label: "before",
        after_label: "after",
        graphic_overlay_color: "#3E74A6",
      },
    },
    {
      name: "fallback-optional-missing",
      slots: {
        headline: "A calmer scalp routine",
        body_text: "Simple product steps for fresher-feeling hair.",
        product_image: landscapeProduct,
        before_image: wideBefore,
        after_image: tallAfter,
        before_label: "before",
        after_label: "after",
      },
    },
  ] as const;
  const report: Array<{ name: string; output: string; qa: unknown }> = [];
  for (const fixture of fixtures) {
    const rendered = await renderClinicalBeforeAfterGrid(fixture.slots);
    const output = path.join(galleryPath, `${fixture.name}.png`);
    await writeFile(output, rendered.bytes);
    report.push({
      name: fixture.name,
      output,
      qa: await qaClinicalBeforeAfterGrid(rendered),
    });
  }
  await writeFile(
    path.join(galleryPath, "qa-report.json"),
    JSON.stringify(
      { import: clinicalBeforeAfterGridImport, fixtures: report },
      null,
      2,
    ),
  );
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
}

await main();
