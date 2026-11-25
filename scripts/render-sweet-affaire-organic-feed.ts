import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import { chromium } from "playwright";
import sharp from "sharp";

import {
  editorialBrandHtml,
  foodSpotlightHtml,
  minimalBrandedPhotoHtml,
  photoOnlyHtml,
  renderSocialCreative,
  simpleEducationalHtml,
  type HtmlSocialRenderInput,
} from "../lib/creatives/html-renderer/html-social-renderer";

const root = process.cwd();
const outputRoot = path.join(root, "test/gallery/html-renderer/sweet-affaire-organic-feed");
const approvedAssetPath = "/private/tmp/sweet-affaire-approved.webp";
const sourceAssetId = "2dd09b0c-8269-4be8-83e5-3d0354ef4283";
const localChrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

function dataUrl(bytes: Buffer) {
  return `data:image/webp;base64,${bytes.toString("base64")}`;
}

const shared = {
  width: 1080,
  height: 1350,
  brand: {
    name: "Sweet Affaire",
    primaryColor: "#6F4E37",
    secondaryColor: "#F4EDE4",
    backgroundColor: "#FFFDF9",
    textColor: "#2D211A",
  },
};

const definitions = [
  {
    id: "01-photo-only",
    strategy: "PHOTO_ONLY",
    description: "Real dessert photography fills the post. Branding is limited to a very small, translucent maker mark.",
    input: { ...shared, templateId: "photo-only-01", content: {} },
    html: photoOnlyHtml,
  },
  {
    id: "02-minimal-branded-photo",
    strategy: "MINIMAL_BRANDED_PHOTO",
    description: "A photograph-led post with a compact caption rail and one restrained brand mark.",
    input: { ...shared, templateId: "minimal-branded-photo-01", content: { headline: "Strawberry cheesecake kind of Friday" } },
    html: minimalBrandedPhotoHtml,
  },
  {
    id: "03-editorial-brand",
    strategy: "EDITORIAL_BRAND",
    description: "An occasional editorial layout with tighter spacing and no repeated business name.",
    input: { ...shared, templateId: "editorial-brand-02", content: { eyebrow: "Dessert, made for the table", headline: "Make room for something sweet", body: "Crepes, cakes and sundaes at Sweet Affaire in Milton Keynes." } },
    html: editorialBrandHtml,
  },
  {
    id: "04-simple-educational",
    strategy: "SIMPLE_EDUCATIONAL",
    description: "A factual business introduction using only confirmed menu and location information.",
    input: { ...shared, templateId: "simple-educational-01", content: { eyebrow: "A Sweet Affaire dessert note", headline: "Crepes, cakes and sundaes", body: "A fine-dining dessert restaurant in Milton Keynes." } },
    html: simpleEducationalHtml,
  },
  {
    id: "05-food-spotlight",
    strategy: "PRODUCT_FOOD_SPOTLIGHT",
    description: "The dessert remains the subject, supported by short menu-magazine copy rather than a sales message.",
    input: { ...shared, templateId: "food-spotlight-01", content: { eyebrow: "Dessert spotlight", headline: "Strawberries on the table", body: "A Sweet Affaire cake moment." } },
    html: foodSpotlightHtml,
  },
] as const;

async function renderContactSheet(items: Array<{ id: string; strategy: string; imageData: string }>) {
  const cardWidth = 248;
  const cardHeight = 310;
  const pageWidth = 1480;
  const pageHeight = 490;
  const cards = items.map((item) => `<article><img src="${item.imageData}" alt="" /><p>${item.strategy.replaceAll("_", " ")}</p></article>`).join("");
  const html = `<!doctype html><html><head><style>
    *{box-sizing:border-box} html,body{margin:0;width:${pageWidth}px;height:${pageHeight}px;background:#fffdf9;color:#2d211a;font-family:Arial,Helvetica,sans-serif}
    main{height:100%;padding:36px 42px;background:linear-gradient(135deg,#fffdf9,#f4ede4)}
    h1{margin:0 0 26px;font-family:Georgia,'Times New Roman',serif;font-size:32px;letter-spacing:-.04em}
    section{display:flex;gap:24px} article{width:${cardWidth}px;margin:0} img{display:block;width:${cardWidth}px;height:${cardHeight}px;object-fit:cover;border-radius:12px;box-shadow:0 7px 18px rgba(45,33,26,.14)} p{margin:12px 0 0;font-size:12px;font-weight:700;letter-spacing:.06em;color:#6f4e37}
  </style></head><body><main><h1>Sweet Affaire · organic feed experiment</h1><section>${cards}</section></main></body></html>`;
  const browser = await chromium.launch({ headless: true, executablePath: process.env.HTML_RENDERER_CHROME_PATH ?? localChrome });
  try {
    const page = await browser.newPage({ viewport: { width: pageWidth, height: pageHeight }, deviceScaleFactor: 1 });
    await page.setContent(html, { waitUntil: "load" });
    await page.screenshot({ path: path.join(outputRoot, "contact-sheet.png"), type: "png" });
  } finally {
    await browser.close();
  }
}

async function main() {
  await mkdir(outputRoot, { recursive: true });
  const sourceAsset = await readFile(approvedAssetPath);
  const heroImage = dataUrl(sourceAsset);
  const rows: Array<Record<string, unknown>> = [];
  const contactItems: Array<{ id: string; strategy: string; imageData: string }> = [];

  for (const definition of definitions) {
    const input: HtmlSocialRenderInput = { ...definition.input, assets: { heroImage, heroPosition: "center" } };
    const outputPath = path.join(outputRoot, `${definition.id}.png`);
    const html = definition.html(input);
    const result = await renderSocialCreative(input, outputPath);
    await writeFile(path.join(outputRoot, `${definition.id}.html`), html);
    const metadata = result.success ? await sharp(outputPath).metadata() : undefined;
    const imageData = result.success ? dataUrl(await readFile(outputPath)) : "";
    if (result.success) contactItems.push({ id: definition.id, strategy: definition.strategy, imageData });
    rows.push({
      id: definition.id,
      presentationStrategy: definition.strategy,
      summary: definition.description,
      asset: { sourceAssetId, source: "approved real Sweet Affaire asset", localExperimentPath: approvedAssetPath },
      copy: input.content,
      htmlTemplate: input.templateId,
      dimensions: metadata?.width && metadata?.height ? `${metadata.width}x${metadata.height}` : null,
      renderTimeMs: result.renderTimeMs,
      qa: result.qa ?? null,
      success: result.success,
      error: result.error ?? null,
    });
  }
  await renderContactSheet(contactItems);
  const allPass = rows.every((row) => row.success === true);
  const report = {
    generatedAt: new Date().toISOString(),
    experiment: "SWEET_AFFAIRE_ORGANIC_FEED_HTML_CSS",
    productionEnabled: false,
    aiUsed: false,
    externalCreativeProvidersUsed: [],
    feedAssessment: {
      organicSocialFeel: "Photo-led routes are strongest; editorial and educational routes should remain occasional content-plan variations.",
      visualVariety: "Five intentionally distinct presentation strategies, all based on the same real asset to test layout rather than image selection.",
      brandConsistency: "Shared colour and typography system; business name appears once per post at most.",
      repeatedLayouts: "No layout is reused, though this is a small single-asset experiment and needs future multi-asset review.",
      adLikeness: "No CTAs, prices, offers, urgency, buttons, testimonials or unsupported claims.",
      managedInstagramAccount: "Promising as a mixed feed, with PHOTO_ONLY and MINIMAL_BRANDED_PHOTO forming the natural core.",
    },
    result: allPass ? "READY_FOR_VISUAL_REVIEW" : "QA_FAILURE_REQUIRES_REVIEW",
    posts: rows,
  };
  await writeFile(path.join(outputRoot, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  const markdown = [
    "# Sweet Affaire organic feed experiment",
    "",
    `Result: **${report.result}**`,
    "",
    "This is an isolated HTML/CSS experiment using one approved Sweet Affaire asset. No AI or third-party creative provider was used, and no production flow was changed.",
    "",
    "| Post | Strategy | Template | Copy | Render | QA |",
    "|---|---|---|---|---:|---|",
    ...rows.map((row) => `| ${row.id} | ${row.presentationStrategy} | ${row.htmlTemplate} | ${(row.copy as { headline?: string }).headline ?? "—"} | ${row.renderTimeMs}ms | ${row.success ? "PASS" : "FAIL"} |`),
    "",
    "## Feed assessment",
    "",
    "- **Organic social feel:** Photo-only and minimal-branded variations feel most natural; the other routes add planned variety.",
    "- **Brand consistency:** Shared colours and typography, with one brand mark per post at most.",
    "- **Ad-likeness:** No CTA, price, offer, urgency, buttons, testimonials or unsupported claims.",
    "- **Recommendation:** Visually review before any production integration. Use photo-first variants as the likely core, with editorial and educational posts used sparingly.",
  ].join("\n");
  await writeFile(path.join(outputRoot, "report.md"), `${markdown}\n`);
  if (!allPass) process.exitCode = 1;
}

void main();
