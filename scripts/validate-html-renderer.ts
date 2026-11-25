import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import sharp from "sharp";

import {
  editorialPhotoHeadlineHtml,
  renderSocialCreative,
  type HtmlSocialRenderInput,
} from "../lib/creatives/html-renderer/html-social-renderer";

const root = process.cwd();
const outputRoot = path.join(root, "test/gallery/html-renderer");

function dataUrl(bytes: Buffer, mimeType: string) {
  return `data:${mimeType};base64,${bytes.toString("base64")}`;
}

async function imageDataUrl(relativePath: string) {
  const absolutePath = path.join(root, relativePath);
  const bytes = await readFile(absolutePath);
  const extension = path.extname(relativePath).toLowerCase();
  const mimeType =
    extension === ".png"
      ? "image/png"
      : extension === ".jpg" || extension === ".jpeg"
        ? "image/jpeg"
        : "image/webp";
  return { data: dataUrl(bytes, mimeType), absolutePath };
}

const fixtureDefinitions = [
  {
    id: "local-service",
    assetPath: "public/comparisons/local-service.webp",
    input: {
      width: 1080,
      height: 1350,
      templateId: "editorial-photo-headline-01",
      content: {
        eyebrow: "Electrical safety tips",
        headline: "3 things to check before choosing an electrician",
        body: "A little planning now can save expensive changes later.",
        label: "Practical guidance",
      },
      brand: {
        name: "Cedar Electrical",
        primaryColor: "#BB5A42",
        secondaryColor: "#D7A35F",
        backgroundColor: "#F7F0E8",
        textColor: "#302721",
      },
    },
  },
  {
    id: "saas",
    assetPath: "public/staging/content-rail/saas-permissions.webp",
    input: {
      width: 1080,
      height: 1350,
      templateId: "editorial-photo-headline-01",
      content: {
        eyebrow: "A better content workflow",
        headline: "Stop spending Monday deciding what to post",
        body: "Plan the week once, then get back to building.",
        label: "Made for focused teams",
      },
      brand: {
        name: "Northstar",
        primaryColor: "#4C63C7",
        secondaryColor: "#7E9FF6",
        backgroundColor: "#F4F6FF",
        textColor: "#20253B",
      },
    },
  },
  {
    id: "ecommerce",
    assetPath: "public/demo/canal-street-coffee-product-demo.png",
    input: {
      width: 1080,
      height: 1350,
      templateId: "editorial-photo-headline-01",
      content: {
        eyebrow: "Behind the product",
        headline: "Why this detail makes such a difference",
        body: "A closer look at how the product is made.",
        label: "Thoughtfully made",
      },
      brand: {
        name: "Canal Street Coffee",
        primaryColor: "#9D4E2F",
        secondaryColor: "#D4A163",
        backgroundColor: "#FFF9F1",
        textColor: "#2B211D",
      },
    },
  },
] as const;

async function main() {
  await mkdir(outputRoot, { recursive: true });
  const report = [] as Array<Record<string, unknown>>;
  for (const fixture of fixtureDefinitions) {
    const asset = await imageDataUrl(fixture.assetPath);
    const input: HtmlSocialRenderInput = {
      ...fixture.input,
      assets: { heroImage: asset.data },
    };
    const outputPath = path.join(outputRoot, `${fixture.id}.png`);
    const html = editorialPhotoHeadlineHtml(input);
    const result = await renderSocialCreative(input, outputPath);
    await writeFile(path.join(outputRoot, `${fixture.id}.html`), html);
    const metadata = result.success ? await sharp(outputPath).metadata() : null;
    report.push({
      fixture: fixture.id,
      template: input.templateId,
      dimensions:
        metadata?.width && metadata?.height
          ? `${metadata.width}x${metadata.height}`
          : null,
      renderTimeMs: result.renderTimeMs,
      fileSizeBytes: result.success
        ? (await readFile(outputPath)).byteLength
        : 0,
      success: result.success,
      headlineLength: input.content.headline?.length ?? 0,
      assetUsed: asset.absolutePath,
      qa: result.qa ?? null,
      error: result.error ?? null,
    });
  }
  const sharpComparisonSource = path.join(
    root,
    "test/gallery/onboarding-internal-qa/photo-headline-01/local-service.png",
  );
  await copyFile(
    sharpComparisonSource,
    path.join(outputRoot, "local-service-sharp-comparison.png"),
  );
  const successful = report.filter((item) => item.success === true).length;
  const markdown = [
    "# BrandForge HTML/CSS Renderer MVP",
    "",
    `Result: **${successful === fixtureDefinitions.length ? "PROMISING" : "NEEDS_DESIGN_WORK"}**`,
    "",
    "This isolated experiment renders a single organic-social layout with React/HTML/CSS and local Chromium. Sharp is used only to read output metadata.",
    "",
    "| Fixture | Output | Render time | File size | Result |",
    "|---|---:|---:|---:|---|",
    ...report.map(
      (item) =>
        `| ${item.fixture} | ${item.dimensions ?? "—"} | ${item.renderTimeMs}ms | ${item.fileSizeBytes} bytes | ${item.success ? "PASS" : "FAIL"} |`,
    ),
    "",
    "## Comparison",
    "",
    "`local-service-sharp-comparison.png` is the existing Sharp output. `local-service.png` is the HTML/CSS output. Review typography, spacing, crop and overall balance manually; this report does not claim a winner automatically.",
  ].join("\n");
  await writeFile(
    path.join(outputRoot, "report.json"),
    `${JSON.stringify({ generatedAt: new Date().toISOString(), renderer: "HTML_CSS_PLAYWRIGHT_MVP", productionEnabled: false, fixtures: report }, null, 2)}\n`,
  );
  await writeFile(path.join(outputRoot, "report.md"), `${markdown}\n`);
  if (successful !== fixtureDefinitions.length) process.exitCode = 1;
}

void main();
