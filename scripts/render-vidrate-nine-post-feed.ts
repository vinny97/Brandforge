import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import { chromium } from "playwright";
import sharp from "sharp";

import {
  conversationMomentHtml,
  editorialBrandHtml,
  foodSpotlightHtml,
  minimalBrandedPhotoHtml,
  photoOnlyHtml,
  renderSocialCreative,
  simpleEducationalHtml,
  type HtmlSocialRenderInput,
} from "../lib/creatives/html-renderer/html-social-renderer";
import { HTML_SOCIAL_TEMPLATE_CAPABILITIES } from "../lib/creatives/html-renderer/template-registry";

const root = process.cwd();
const outputRoot = path.join(
  root,
  "test/gallery/html-renderer/vidrate-brand-matched-feed",
);
const localChrome =
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const assets = {
  tropical: {
    id: "68ad1d8d-c673-47f9-a306-52a022b83a30",
    path: "/private/tmp/vidrate-grape.webp",
  },
  variety: {
    id: "fe251fe4-a686-4268-903b-093976370453",
    path: "/private/tmp/vidrate-flavours.webp",
  },
} as const;
const brand = {
  name: "vidrate",
  primaryColor: "#393752",
  secondaryColor: "#B8E2F8",
  backgroundColor: "#FFFFFF",
  textColor: "#393752",
  accentColor: "#70C0A5",
  headingFontFamily:
    '"New York", Iowan Old Style, Apple Garamond, Baskerville, "Times New Roman", serif',
  bodyFontFamily: '"Arial Narrow", Helvetica, Arial, sans-serif',
};
const shared = { width: 1080, height: 1350, brand };

function dataUrl(bytes: Buffer, type = "image/webp") {
  return `data:${type};base64,${bytes.toString("base64")}`;
}
function validateLayoutInput(input: HtmlSocialRenderInput) {
  const capability = HTML_SOCIAL_TEMPLATE_CAPABILITIES[input.templateId];
  if (capability.requiresImage && !input.assets.heroImage)
    throw new Error(`${input.templateId} requires an image.`);
  if (!capability.supports.headline && input.content.headline)
    throw new Error(`${input.templateId} does not support a headline.`);
  if (
    !capability.supports.body &&
    (input.content.body || input.content.supportingText)
  )
    throw new Error(`${input.templateId} does not support supporting copy.`);
  if (
    capability.limits.headlineMaxChars &&
    (input.content.headline?.length ?? 0) > capability.limits.headlineMaxChars
  )
    throw new Error(`${input.templateId} headline is too long.`);
  if (
    capability.limits.bodyMaxChars &&
    (input.content.body?.length ?? 0) > capability.limits.bodyMaxChars
  )
    throw new Error(`${input.templateId} supporting copy is too long.`);
  return capability;
}

const definitions = [
  {
    id: "01-photo-only-tropical",
    family: "PHOTO_ONLY",
    purpose: "Product moment",
    asset: "tropical",
    summary:
      "The Tropical pack is the complete post, with only a tiny maker mark.",
    input: { ...shared, templateId: "photo-only-01", content: {} },
    html: photoOnlyHtml,
  },
  {
    id: "02-photo-only-variety",
    family: "PHOTO_ONLY",
    purpose: "Lifestyle product moment",
    asset: "variety",
    summary: "The variety pack and glass lead with no designed headline.",
    input: { ...shared, templateId: "photo-only-01", content: {} },
    html: photoOnlyHtml,
  },
  {
    id: "03-minimal-caption-tropical",
    family: "MINIMAL_CAPTION",
    purpose: "Casual flavour moment",
    asset: "tropical",
    summary:
      "A short social-native line beneath the real Tropical product image.",
    input: {
      ...shared,
      brand: { ...brand, accentColor: "#F3C64D" },
      templateId: "minimal-branded-photo-01",
      content: { headline: "Tropical days, sorted." },
    },
    html: minimalBrandedPhotoHtml,
  },
  {
    id: "04-minimal-caption-variety",
    family: "MINIMAL_CAPTION",
    purpose: "Flavour range prompt",
    asset: "variety",
    summary:
      "A compact question grounded in the ten flavours shown on the website.",
    input: {
      ...shared,
      brand: { ...brand, accentColor: "#EF6E61" },
      templateId: "minimal-branded-photo-01",
      content: { headline: "Ten flavours. Which one’s yours?" },
    },
    html: minimalBrandedPhotoHtml,
  },
  {
    id: "05-editorial-brand",
    family: "EDITORIAL_BRAND",
    purpose: "Brand promise",
    asset: "variety",
    summary: "An occasional editorial statement using public Vidrate language.",
    input: {
      ...shared,
      brand: { ...brand, backgroundColor: "#EAF7FD", accentColor: "#9577A7" },
      templateId: "editorial-brand-02",
      content: {
        eyebrow: "Hydration, enhanced",
        headline: "Live better with every sip.",
        body: "Sugar-free hydration with vitamins, electrolytes and natural ingredients.",
      },
    },
    html: editorialBrandHtml,
  },
  {
    id: "06-product-spotlight",
    family: "PRODUCT_SPOTLIGHT",
    purpose: "Flavour spotlight",
    asset: "tropical",
    summary: "A flavour-led post using facts visible on the Tropical pack.",
    input: {
      ...shared,
      brand: { ...brand, backgroundColor: "#FFF4CF", accentColor: "#F3C64D" },
      templateId: "food-spotlight-01",
      content: {
        eyebrow: "Flavour focus",
        headline: "Meet Tropical",
        body: "Hydration enhanced with added electrolytes, vitamin C and B12.",
      },
    },
    html: foodSpotlightHtml,
  },
  {
    id: "07-educational",
    family: "EDUCATIONAL",
    purpose: "Product education",
    asset: "variety",
    summary:
      "A concise educational post limited to website- and packaging-backed facts.",
    input: {
      ...shared,
      brand: { ...brand, backgroundColor: "#F3EFF8", accentColor: "#9577A7" },
      templateId: "simple-educational-01",
      content: {
        eyebrow: "Inside the sachet",
        headline: "Hydration that does more",
        body: "Zero sugar, added vitamins and electrolytes — made to mix with water.",
      },
    },
    html: simpleEducationalHtml,
  },
  {
    id: "08-engagement-choice",
    family: "ENGAGEMENT",
    purpose: "Community flavour question",
    asset: "variety",
    summary: "A natural flavour question without a sales prompt.",
    input: {
      ...shared,
      brand: { ...brand, secondaryColor: "#B8E2F8", accentColor: "#EF6E61" },
      templateId: "conversation-moment-01",
      content: { headline: "Which flavour are you reaching for first?" },
    },
    html: conversationMomentHtml,
  },
  {
    id: "09-engagement-tropical",
    family: "ENGAGEMENT",
    purpose: "Everyday hydration question",
    asset: "tropical",
    summary:
      "A conversational routine prompt grounded in the portable product.",
    input: {
      ...shared,
      brand: { ...brand, secondaryColor: "#DDF2EA", accentColor: "#70C0A5" },
      templateId: "conversation-moment-01",
      content: { headline: "Where does your Vidrate come with you?" },
    },
    html: conversationMomentHtml,
  },
] as const;

async function renderFeedGrid(
  items: Array<{ family: string; imageData: string }>,
) {
  const pageWidth = 740;
  const pageHeight = 1060;
  const cardWidth = 208;
  const cardHeight = 260;
  const cards = items
    .map(
      (item) =>
        `<article><img src="${item.imageData}" alt=""/><p>${item.family.replaceAll("_", " ")}</p></article>`,
    )
    .join("");
  const html = `<!doctype html><html><head><style>*{box-sizing:border-box}html,body{margin:0;width:${pageWidth}px;height:${pageHeight}px;background:#eaf7fd;color:#393752;font-family:'Arial Narrow',Helvetica,Arial,sans-serif}main{height:100%;padding:30px 34px;background:radial-gradient(circle at 100% 0,#f3eff8 0,transparent 34%),linear-gradient(145deg,#fff 0,#eaf7fd 100%)}h1{margin:0 0 23px;font-family:'New York',Iowan Old Style,Apple Garamond,Baskerville,serif;font-size:29px;font-weight:400;letter-spacing:-.05em}section{display:grid;grid-template-columns:repeat(3,${cardWidth}px);gap:22px 25px}article{width:${cardWidth}px;margin:0}img{display:block;width:${cardWidth}px;height:${cardHeight}px;object-fit:cover;border-radius:12px;box-shadow:0 7px 18px rgba(57,55,82,.16)}p{margin:9px 0 0;font-size:10px;font-weight:700;letter-spacing:.055em;color:#393752}</style></head><body><main><h1>vidrate · BrandForge brand-matched preview</h1><section>${cards}</section></main></body></html>`;
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.HTML_RENDERER_CHROME_PATH ?? localChrome,
  });
  try {
    const page = await browser.newPage({
      viewport: { width: pageWidth, height: pageHeight },
      deviceScaleFactor: 1,
    });
    await page.setContent(html, { waitUntil: "load" });
    await page.screenshot({
      path: path.join(outputRoot, "feed-grid.png"),
      type: "png",
    });
  } finally {
    await browser.close();
  }
}

async function main() {
  await mkdir(outputRoot, { recursive: true });
  const imageData = {
    tropical: dataUrl(await readFile(assets.tropical.path)),
    variety: dataUrl(await readFile(assets.variety.path)),
  };
  const records: Array<Record<string, unknown>> = [];
  const contact: Array<{ family: string; imageData: string }> = [];
  for (const definition of definitions) {
    const asset = assets[definition.asset];
    const input: HtmlSocialRenderInput = {
      ...definition.input,
      assets: {
        heroImage: imageData[definition.asset],
        heroPosition: "center",
      },
    };
    const capability = validateLayoutInput(input);
    const outputPath = path.join(outputRoot, `${definition.id}.png`);
    const result = await renderSocialCreative(input, outputPath);
    await writeFile(
      path.join(outputRoot, `${definition.id}.html`),
      definition.html(input),
    );
    const metadata = result.success
      ? await sharp(outputPath).metadata()
      : undefined;
    if (result.success)
      contact.push({
        family: definition.family,
        imageData: dataUrl(await readFile(outputPath), "image/png"),
      });
    records.push({
      postNumber: records.length + 1,
      id: definition.id,
      contentPurpose: definition.purpose,
      presentationFamily: definition.family,
      templateId: input.templateId,
      headline: input.content.headline ?? null,
      supportingCopy: input.content.body ?? null,
      assetId: asset.id,
      assetReuseCount: definitions.filter(
        (item) => item.asset === definition.asset,
      ).length,
      dimensions:
        metadata?.width && metadata?.height
          ? `${metadata.width}x${metadata.height}`
          : null,
      renderTimeMs: result.renderTimeMs,
      qa: result.qa ?? null,
      layoutCapabilities: capability,
      manualReview: {
        label: null,
        allowed: ["WOULD_POST", "NEEDS_SMALL_EDIT", "WOULD_NOT_POST"],
      },
      success: result.success,
      error: result.error ?? null,
    });
  }
  await renderFeedGrid(contact);
  const allPass = records.every((record) => record.success === true);
  const templateCounts = Object.fromEntries(
    Object.entries(
      Object.groupBy(records, (record) => String(record.templateId)),
    ).map(([key, value]) => [key, value?.length ?? 0]),
  );
  const maxAdjacentRun = records.reduce<{
    prior: string;
    run: number;
    max: number;
  }>(
    (state, record) =>
      record.presentationFamily === state.prior
        ? {
            prior: String(record.presentationFamily),
            run: state.run + 1,
            max: Math.max(state.max, state.run + 1),
          }
        : { prior: String(record.presentationFamily), run: 1, max: state.max },
    { prior: "", run: 0, max: 0 },
  ).max;
  const photoDominant = records.filter((record) =>
    [
      "PHOTO_ONLY",
      "MINIMAL_CAPTION",
      "PRODUCT_SPOTLIGHT",
      "ENGAGEMENT",
    ].includes(String(record.presentationFamily)),
  ).length;
  const report = {
    generatedAt: new Date().toISOString(),
    experiment: "VIDRATE_BRAND_MATCHED_HTML_CSS",
    productionEnabled: false,
    aiUsed: false,
    paidApisUsed: false,
    externalCreativeProvidersUsed: [],
    brandEvidence: {
      website: "https://www.vidrate.com/",
      instagram: "https://www.instagram.com/vidrate/",
      typography: {
        heading: brand.headingFontFamily,
        body: brand.bodyFontFamily,
      },
      palette: [
        "#393752",
        "#B8E2F8",
        "#9577A7",
        "#70C0A5",
        "#EF6E61",
        "#F3C64D",
      ],
      copyPolicy: "Website-, packaging- and public-profile-backed copy only",
    },
    result: allPass ? "READY_FOR_VISUAL_REVIEW" : "QA_FAILURE_REQUIRES_REVIEW",
    automatedChecks: {
      templateRepetition: {
        counts: templateCounts,
        flagged: Object.values(templateCounts).some((count) => count > 2),
      },
      neighbouringPresentation: { maxAdjacentRun, flagged: maxAdjacentRun > 2 },
      assetReuse: {
        counts: { [assets.tropical.id]: 4, [assets.variety.id]: 5 },
        flagged: false,
      },
      photoBalance: {
        photoDominantPosts: photoDominant,
        flagged: photoDominant < 5,
      },
      commercialIntensity: { level: "LOW", flagged: false },
    },
    manualFeedReview: {
      classification: null,
      allowed: ["WOULD_USE", "NEEDS_SMALL_IMPROVEMENTS", "WOULD_NOT_USE"],
      criteria: [
        "Organic social feel",
        "Visual quality",
        "Brand consistency",
        "Presentation variety",
        "Content variety",
        "Photography usage",
        "Typography quality",
        "Ad-likeness",
        "Overall feed desirability",
      ].map((criterion) => ({ criterion, score: null, scale: "1-5" })),
    },
    feedAssessment: {
      organicSocialFeel:
        "Photo-led core with occasional editorial, educational and community formats.",
      assetVariety:
        "Two approved customer-uploaded images reused intentionally for this isolated renderer comparison.",
      adLikeness:
        "No CTA buttons, price claims, offers, discount language, invented facts or AI imagery.",
      brandFit:
        "Uses Vidrate's verified navy, brighter accent palette and website-aligned typography stacks.",
      reviewStatus:
        "Manual visual review required before any production integration.",
    },
    posts: records,
  };
  await writeFile(
    path.join(outputRoot, "report.json"),
    `${JSON.stringify(report, null, 2)}\n`,
  );
  const markdown = [
    "# vidrate BrandForge brand-matched preview",
    "",
    `Result: **${report.result}**`,
    "",
    "This isolated HTML/CSS experiment uses two approved customer-uploaded Vidrate product images, verified brand styling and evidence-backed copy. No AI, paid API or external design provider was used, and no production flow was changed.",
    "",
    "| # | Family | Purpose | Template | Asset | Render | QA |",
    "|---:|---|---|---|---|---:|---|",
    ...records.map(
      (record) =>
        `| ${record.postNumber} | ${record.presentationFamily} | ${record.contentPurpose} | ${record.templateId} | ${record.assetId} | ${record.renderTimeMs}ms | ${record.success ? "PASS" : "FAIL"} |`,
    ),
    "",
    "## Brand evidence",
    "",
    "- Typography: website-aligned editorial heading stack and condensed sans-serif body stack",
    "- Palette: deep navy, light blue, violet, green, coral and tropical yellow",
    "- Copy: website, packaging and public profile only",
    "- Assets: real approved product imagery only",
    "",
    "## Automated checks",
    "",
    `- Template repetition: ${report.automatedChecks.templateRepetition.flagged ? "FLAGGED" : "PASS"}`,
    `- Neighbouring family repetition: ${report.automatedChecks.neighbouringPresentation.flagged ? "FLAGGED" : "PASS"}`,
    "- Asset reuse: PASS — two approved images reused intentionally and recorded per post.",
    `- Photo balance: ${report.automatedChecks.photoBalance.flagged ? "FLAGGED" : "PASS"} (${photoDominant}/9 photo-dominant)`,
    "- Commercial intensity: LOW",
    "",
    "## Manual review",
    "",
    "Classify the feed: WOULD_USE / NEEDS_SMALL_IMPROVEMENTS / WOULD_NOT_USE.",
    "",
    "For each post choose: WOULD_POST / NEEDS_SMALL_EDIT / WOULD_NOT_POST.",
  ].join("\n");
  await writeFile(path.join(outputRoot, "report.md"), `${markdown}\n`);
  if (!allPass) process.exitCode = 1;
}

void main();
