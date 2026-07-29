import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import sharp from "sharp";

import { pilotTemplateDefinitions } from "../lib/templates/pilot-template-definitions";
import { qualifyTemplateDefinition } from "../lib/templates/qualification";
import { runTemplateRenderQa } from "../lib/templates/render-qa";
import {
  SharpSvgTemplateRendererV2,
  type TemplateBrandTokens,
} from "../lib/templates/sharp-svg-renderer-v2";

const outputDirectory = path.resolve(
  process.cwd(),
  "docs/templates/pilot-previews/pedestal-product-showcase",
);
const photographicProductPath = path.join(
  outputDirectory,
  "photographic-product.png",
);
const template = pilotTemplateDefinitions[0]!;
const qualifiedTemplate = { ...template, status: "QUALIFIED" as const };

const warmBrand: TemplateBrandTokens = {
  name: "Morrow Rituals",
  primaryColour: "#9A422C",
  accentColour: "#D8A56D",
  backgroundColour: "#241A17",
  foregroundColour: "#FFF8F0",
  headingFont: "Arial",
  bodyFont: "Arial",
};
const nightBrand: TemplateBrandTokens = {
  ...warmBrand,
  primaryColour: "#385F7A",
  accentColour: "#A9D7E8",
  backgroundColour: "#101D27",
};

const sourceAsset = {
  id: "pilot-product-image",
  workspace_id: "pilot-workspace",
  brand_id: "pilot-brand",
  source: "AI_GENERATED",
  type: "PRODUCT_IMAGE",
  mime_type: "image/png",
  width: 1280,
  height: 1280,
  approval_status: "APPROVED" as const,
  eligibility_status: "READY_TO_USE" as const,
  is_preferred: false,
  do_not_use: false,
  subject_tags: ["serum", "product"],
};

async function transparentProduct() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1200"><g transform="translate(270 90)"><rect x="115" y="0" width="230" height="230" rx="38" fill="#F6E6D1"/><rect x="20" y="195" width="420" height="710" rx="95" fill="#C46E32"/><rect x="44" y="220" width="372" height="650" rx="76" fill="#EFA868" opacity=".62"/><rect x="80" y="420" width="300" height="190" rx="18" fill="#FFF8F0"/><circle cx="230" cy="510" r="48" fill="#C46E32" opacity=".3"/></g></svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

async function pilotLogo() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="260" height="100"><rect width="260" height="100" rx="22" fill="#FFF8F0"/><text x="130" y="63" text-anchor="middle" font-family="Arial" font-size="34" font-weight="700" fill="#241A17">MR</text></svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

async function main() {
  await mkdir(outputDirectory, { recursive: true });
  const qualification = qualifyTemplateDefinition(template);
  const renderer = new SharpSvgTemplateRendererV2();
  const photographicProduct = await readFile(photographicProductPath);
  const transparent = await transparentProduct();
  const logo = await pilotLogo();
  await writeFile(
    path.join(outputDirectory, "transparent-product.png"),
    transparent,
  );
  await writeFile(path.join(outputDirectory, "pilot-logo.png"), logo);

  const cases = [
    {
      id: "photographic-square-normal",
      format: "INSTAGRAM_SQUARE" as const,
      brand: warmBrand,
      image: photographicProduct,
      copy: {
        headline: "A daily ritual, refined",
        supportingText:
          "Lightweight hydration for skin that feels calm, balanced and cared for.",
        cta: "Discover the ritual",
      },
    },
    {
      id: "photographic-portrait-normal",
      format: "INSTAGRAM_PORTRAIT" as const,
      brand: warmBrand,
      image: photographicProduct,
      copy: {
        headline: "A daily ritual, refined",
        supportingText:
          "Lightweight hydration for skin that feels calm, balanced and cared for.",
        cta: "Discover the ritual",
      },
    },
    {
      id: "photographic-portrait-long-copy",
      format: "INSTAGRAM_PORTRAIT" as const,
      brand: warmBrand,
      image: photographicProduct,
      copy: {
        headline: "A replenishing ritual for everyday balance",
        supportingText:
          "A concentrated daily serum that layers effortlessly and leaves skin feeling hydrated, comfortable and visibly renewed.",
        cta: "Shop the serum",
      },
    },
    {
      id: "transparent-product-portrait",
      format: "INSTAGRAM_PORTRAIT" as const,
      brand: warmBrand,
      image: transparent,
      copy: {
        headline: "Meet your new essential",
        supportingText: "A simple formula made for everyday care.",
        cta: "Explore now",
      },
    },
    {
      id: "night-variant-portrait",
      format: "INSTAGRAM_PORTRAIT" as const,
      brand: nightBrand,
      image: photographicProduct,
      copy: {
        headline: "Care that fits your evening",
        supportingText: "A quiet reset for your skin and your routine.",
        cta: "Make it yours",
      },
    },
  ];

  const rendered = await Promise.all(
    cases.map(async (item) => {
      const result = await renderer.render({
        template: qualifiedTemplate,
        format: item.format,
        platform: "INSTAGRAM",
        brand: item.brand,
        approvedImages: [item.image],
        logo,
        focalPosition: { x: 0.5, y: 0.55 },
        copy: item.copy,
      });
      const qa = await runTemplateRenderQa({
        rendered: result,
        template: qualifiedTemplate,
        brand: item.brand,
        workspaceId: "pilot-workspace",
        brandId: "pilot-brand",
        sourceAssets: [
          {
            ...sourceAsset,
            width: result.metadata.format === "INSTAGRAM_SQUARE" ? 1280 : 1280,
            height: 1280,
          },
        ],
      });
      const file = path.join(outputDirectory, `${item.id}.png`);
      await writeFile(file, result.bytes);
      return {
        id: item.id,
        file: path.relative(process.cwd(), file),
        qa,
        metadata: result.metadata,
      };
    }),
  );

  const previewWidth = 270;
  const previewHeight = 338;
  const previews = await Promise.all(
    rendered.map(async (item) =>
      sharp(path.resolve(item.file))
        .resize(previewWidth, previewHeight, {
          fit: "contain",
          background: "#171716",
        })
        .png()
        .toBuffer(),
    ),
  );
  const columns = 3;
  const contactSheet = sharp({
    create: {
      width: columns * previewWidth,
      height: Math.ceil(previews.length / columns) * previewHeight,
      channels: 4,
      background: "#171716",
    },
  }).composite(
    previews.map((image, index) => ({
      input: image,
      left: (index % columns) * previewWidth,
      top: Math.floor(index / columns) * previewHeight,
    })),
  );
  await contactSheet
    .jpeg({ quality: 90, mozjpeg: true })
    .toFile(path.join(outputDirectory, "contact-sheet.jpg"));

  const report = {
    template: {
      id: template.id,
      version: template.version,
      sourceStatus: template.status,
      productionRegistry: false,
    },
    qualification,
    previewCount: rendered.length,
    renders: rendered.map(({ id, file, qa, metadata }) => ({
      id,
      file,
      qa: { passed: qa.passed, score: qa.score, issues: qa.issues },
      metadata,
    })),
    visualReview: {
      status: "NEEDS_REVIEW",
      findings: [
        "All five previews now use renderer-measured wrapping inside explicit square and portrait safe regions.",
        "The long-copy headline and supporting text wrap without horizontal clipping or declared-region overflow.",
        "The pilot remains DRAFT and outside the production registry pending product-owner visual approval.",
      ],
    },
  };
  await writeFile(
    path.join(outputDirectory, "report.json"),
    `${JSON.stringify(report, null, 2)}\n`,
  );
  console.log(
    JSON.stringify(
      {
        qualification: qualification.status,
        previews: rendered.map((item) => ({
          id: item.id,
          passed: item.qa.passed,
          score: item.qa.score,
        })),
      },
      null,
      2,
    ),
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
