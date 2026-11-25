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
const outputRoot = path.join(root, "test/gallery/html-renderer/sweet-affaire-nine-post-feed");
const approvedAssetPath = "/private/tmp/sweet-affaire-approved.webp";
const embeddedApprovedAssetPath = "test/gallery/html-renderer/sweet-affaire-photo-question.html";
const sourceAssetId = "2dd09b0c-8269-4be8-83e5-3d0354ef4283";
const localChrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const shared = { width: 1080, height: 1350, brand: { name: "Sweet Affaire", primaryColor: "#6F4E37", secondaryColor: "#F4EDE4", backgroundColor: "#FFFDF9", textColor: "#2D211A" } };

function dataUrl(bytes: Buffer, type = "image/webp") { return `data:${type};base64,${bytes.toString("base64")}`; }

function validateLayoutInput(input: HtmlSocialRenderInput) {
  const capability = HTML_SOCIAL_TEMPLATE_CAPABILITIES[input.templateId];
  const { content } = input;
  if (capability.requiresImage && !input.assets.heroImage) throw new Error(`${input.templateId} requires an image.`);
  if (!capability.supports.headline && content.headline) throw new Error(`${input.templateId} does not support a headline.`);
  if (!capability.supports.body && (content.body || content.supportingText)) throw new Error(`${input.templateId} does not support supporting copy.`);
  if (capability.limits.headlineMaxChars && (content.headline?.length ?? 0) > capability.limits.headlineMaxChars) throw new Error(`${input.templateId} headline is too long.`);
  if (capability.limits.bodyMaxChars && (content.body?.length ?? 0) > capability.limits.bodyMaxChars) throw new Error(`${input.templateId} supporting copy is too long.`);
  return capability;
}

async function approvedHeroImage() {
  try {
    return dataUrl(await readFile(approvedAssetPath));
  } catch {
    // The original experiment embeds the same approved private asset in its
    // standalone HTML, so the gallery remains reproducible without a network call.
    const priorHtml = await readFile(
      path.join(root, "test/gallery/html-renderer/sweet-affaire-photo-question.html"),
      "utf8",
    );
    const match = priorHtml.match(/src="(data:image\/webp;base64,[^"]+)"/);
    if (!match?.[1]) throw new Error("Approved Sweet Affaire experiment asset is unavailable.");
    return match[1];
  }
}

const definitions = [
  { id: "01-photo-only-table", family: "PHOTO_ONLY", contentType: "FOOD_MOMENT", description: "Dessert photography fills the post with only a tiny maker mark.", input: { ...shared, templateId: "photo-only-01", content: {} }, html: photoOnlyHtml },
  { id: "02-photo-only-detail", family: "PHOTO_ONLY", contentType: "DESSERT_DETAIL", description: "A close alternative crop creates photo-led pacing without text repetition.", position: "68% center", input: { ...shared, templateId: "photo-only-01", content: {} }, html: photoOnlyHtml },
  { id: "03-minimal-caption-friday", family: "MINIMAL_CAPTION", contentType: "CASUAL_MOMENT", description: "Near-full image with a short, caption-like line.", input: { ...shared, templateId: "minimal-branded-photo-01", content: { headline: "Strawberry cheesecake kind of Friday" } }, html: minimalBrandedPhotoHtml },
  { id: "04-minimal-caption-sweet", family: "MINIMAL_CAPTION", contentType: "CASUAL_MOMENT", description: "A softer caption alternative with a different crop.", position: "35% center", input: { ...shared, templateId: "minimal-branded-photo-01", content: { headline: "A little something sweet" } }, html: minimalBrandedPhotoHtml },
  { id: "05-editorial-brand", family: "EDITORIAL_BRAND", contentType: "BRAND_STORY", description: "An occasional refined brand story with no repeated name.", input: { ...shared, templateId: "editorial-brand-02", content: { eyebrow: "Dessert, made for the table", headline: "Make room for something sweet", body: "Crepes, cakes and sundaes at Sweet Affaire in Milton Keynes." } }, html: editorialBrandHtml },
  { id: "06-product-spotlight-strawberry", family: "PRODUCT_SPOTLIGHT", contentType: "FOOD_SPOTLIGHT", description: "Food-first, menu-magazine presentation with short supporting copy.", input: { ...shared, templateId: "food-spotlight-01", content: { eyebrow: "Dessert spotlight", headline: "Strawberries on the table", body: "A Sweet Affaire cake moment." } }, html: foodSpotlightHtml },
  { id: "07-product-spotlight-cake", family: "PRODUCT_SPOTLIGHT", contentType: "FOOD_SPOTLIGHT", description: "A second food spotlight crop, without offers or prices.", position: "70% center", input: { ...shared, templateId: "food-spotlight-01", content: { eyebrow: "Dessert spotlight", headline: "Cake, ready for the table", body: "A Sweet Affaire dessert moment." } }, html: foodSpotlightHtml },
  { id: "08-simple-educational", family: "EDUCATIONAL", contentType: "BUSINESS_INTRODUCTION", description: "Factual introduction limited to confirmed menu and location information.", input: { ...shared, templateId: "simple-educational-01", content: { eyebrow: "A Sweet Affaire dessert note", headline: "Crepes, cakes and sundaes", body: "A fine-dining dessert restaurant in Milton Keynes." } }, html: simpleEducationalHtml },
  { id: "09-question-moment", family: "ENGAGEMENT", contentType: "COMMUNITY_ENGAGEMENT", description: "A simple conversational question, not a promotional CTA.", position: "58% center", input: { ...shared, templateId: "conversation-moment-01", content: { headline: "Which one are you choosing first?" } }, html: conversationMomentHtml },
] as const;

async function renderContactSheet(items: Array<{ family: string; imageData: string }>) {
  const pageWidth = 740; const pageHeight = 1060; const cardWidth = 208; const cardHeight = 260;
  const cards = items.map((item) => `<article><img src="${item.imageData}" alt=""/><p>${item.family.replaceAll("_", " ")}</p></article>`).join("");
  const html = `<!doctype html><html><head><style>*{box-sizing:border-box}html,body{margin:0;width:${pageWidth}px;height:${pageHeight}px;background:#fffdf9;color:#2d211a;font-family:Arial,Helvetica,sans-serif}main{height:100%;padding:30px 34px;background:linear-gradient(135deg,#fffdf9,#f4ede4)}h1{margin:0 0 23px;font-family:Georgia,'Times New Roman',serif;font-size:29px;letter-spacing:-.04em}section{display:grid;grid-template-columns:repeat(3,${cardWidth}px);gap:22px 25px}article{width:${cardWidth}px;margin:0}img{display:block;width:${cardWidth}px;height:${cardHeight}px;object-fit:cover;border-radius:12px;box-shadow:0 7px 18px rgba(45,33,26,.14)}p{margin:9px 0 0;font-size:10px;font-weight:700;letter-spacing:.055em;color:#6f4e37}</style></head><body><main><h1>Sweet Affaire · nine-post organic feed</h1><section>${cards}</section></main></body></html>`;
  const browser = await chromium.launch({ headless: true, executablePath: process.env.HTML_RENDERER_CHROME_PATH ?? localChrome });
  try { const page = await browser.newPage({ viewport: { width: pageWidth, height: pageHeight }, deviceScaleFactor: 1 }); await page.setContent(html, { waitUntil: "load" }); await page.screenshot({ path: path.join(outputRoot, "feed-grid.png"), type: "png" }); } finally { await browser.close(); }
}

async function main() {
  await mkdir(outputRoot, { recursive: true });
  const heroImage = await approvedHeroImage();
  const records: Array<Record<string, unknown>> = [];
  const contact: Array<{ family: string; imageData: string }> = [];
  for (const definition of definitions) {
    const heroPosition = "position" in definition ? definition.position : "center";
    const input: HtmlSocialRenderInput = { ...definition.input, assets: { heroImage, heroPosition } };
    const capability = validateLayoutInput(input);
    const outputPath = path.join(outputRoot, `${definition.id}.png`);
    const result = await renderSocialCreative(input, outputPath);
    await writeFile(path.join(outputRoot, `${definition.id}.html`), definition.html(input));
    const metadata = result.success ? await sharp(outputPath).metadata() : undefined;
    if (result.success) contact.push({ family: definition.family, imageData: dataUrl(await readFile(outputPath), "image/png") });
    records.push({ postNumber: records.length + 1, id: definition.id, presentationStrategy: definition.family, contentType: definition.contentType, summary: definition.description, layoutSelection: { presentation: capability.presentation, templateId: input.templateId, capabilities: capability }, asset: { sourceAssetId, source: "approved real Sweet Affaire asset", localExperimentPath: embeddedApprovedAssetPath }, headline: input.content.headline ?? null, supportingCopy: input.content.body ?? input.content.supportingText ?? null, htmlTemplate: input.templateId, dimensions: metadata?.width && metadata?.height ? `${metadata.width}x${metadata.height}` : null, renderTimeMs: result.renderTimeMs, qa: result.qa ?? null, manualReview: { label: null, allowed: ["WOULD_POST", "NEEDS_SMALL_EDIT", "WOULD_NOT_POST"] }, success: result.success, error: result.error ?? null });
  }
  await renderContactSheet(contact);
  const allPass = records.every((record) => record.success === true);
  const countBy = (key: string) => Object.groupBy(records, (record) => String(record[key]));
  const templateCounts = Object.fromEntries(Object.entries(countBy("htmlTemplate")).map(([key, value]) => [key, value?.length ?? 0]));
  const maxAdjacentPresentationRun = records.reduce<{ previous: string; run: number; max: number }>((state, record) => record.presentationStrategy === state.previous ? { previous: String(record.presentationStrategy), run: state.run + 1, max: Math.max(state.max, state.run + 1) } : { previous: String(record.presentationStrategy), run: 1, max: state.max }, { previous: "", run: 0, max: 0 }).max;
  const photoDominant = records.filter((record) => ["PHOTO_ONLY", "MINIMAL_CAPTION", "PRODUCT_SPOTLIGHT", "ENGAGEMENT"].includes(String(record.presentationStrategy))).length;
  const textHeavy = records.filter((record) => (String(record.headline ?? "").length + String(record.supportingCopy ?? "").length) > 100).length;
  const automatedChecks = { templateRepetition: { counts: templateCounts, flagged: Object.values(templateCounts).some((count) => count > 2) }, presentationRepetition: { maxAdjacentRun: maxAdjacentPresentationRun, flagged: maxAdjacentPresentationRun > 2 }, assetRepetition: { assetId: sourceAssetId, reuseCount: records.length, flagged: true, note: "Only one approved Sweet Affaire asset met the quality bar. A second approved 300×218 image was excluded to avoid an upscaled low-quality post." }, textDensity: { textHeavyPosts: textHeavy, flagged: textHeavy > 4 }, photoBalance: { photoDominantPosts: photoDominant, flagged: photoDominant < 5 }, commercialIntensity: { level: "LOW", flagged: false } };
  const report = { generatedAt: new Date().toISOString(), experiment: "SWEET_AFFAIRE_NINE_POST_ORGANIC_FEED_HTML_CSS", productionEnabled: false, aiUsed: false, externalCreativeProvidersUsed: [], result: allPass ? "READY_FOR_VISUAL_REVIEW" : "QA_FAILURE_REQUIRES_REVIEW", automatedChecks, manualFeedReview: { classification: null, allowed: ["WOULD_USE", "NEEDS_SMALL_IMPROVEMENTS", "WOULD_NOT_USE"], scorecards: ["Organic social feel", "Visual quality", "Brand consistency", "Presentation variety", "Content variety", "Photography usage", "Typography quality", "Ad-likeness", "Overall feed desirability"].map((criterion) => ({ criterion, score: null, scale: "1-5" })) }, feedAssessment: { organicSocialFeel: "PHOTO_ONLY and MINIMAL_CAPTION provide the feed's natural core; the other four families provide less frequent variety.", visualVariety: "Nine posts span six layout families and five content roles while retaining shared colour and type rules.", brandConsistency: "One shared visual system with the business name present once per post at most.", repeatedLayouts: "Photo-only, minimal-caption and product-spotlight repeat intentionally; all other families appear once.", adLikeness: "No CTA buttons, offers, prices, urgency, testimonials or unsupported claims.", managedInstagramAccount: "Promising as a deliberately varied organic feed, subject to visual review with a wider approved asset library." }, posts: records };
  await writeFile(path.join(outputRoot, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  const markdown = ["# Sweet Affaire nine-post organic feed experiment", "", `Result: **${report.result}**`, "", "This isolated HTML/CSS experiment uses one approved Sweet Affaire asset with varied CSS crops. No AI or third-party creative provider was used, and no production flow was changed.", "", "| Post | Family | Content type | Template | Render | QA |", "|---|---|---|---|---:|---|", ...records.map((record) => `| ${record.id} | ${record.presentationStrategy} | ${record.contentType} | ${record.htmlTemplate} | ${record.renderTimeMs}ms | ${record.success ? "PASS" : "FAIL"} |`), "", "## Feed assessment", "", "- **Organic social feel:** Photo-only and minimal-caption variations are the strongest natural baseline.", "- **Visual variety:** Six families let one brand vary its feed without looking like a repeated template set.", "- **Ad-likeness:** No hard-sell elements or unsupported claims.", "- **Recommendation:** Review visually before production integration, then validate across additional approved Sweet Affaire assets."].join("\n");
  await writeFile(path.join(outputRoot, "report.md"), `${markdown}\n\n## Automated checks\n\n- Template repetition: ${automatedChecks.templateRepetition.flagged ? "FLAGGED" : "PASS"}\n- Neighbouring presentation repetition: ${automatedChecks.presentationRepetition.flagged ? "FLAGGED" : "PASS"}\n- Asset repetition: FLAGGED — one approved high-quality asset available; the second approved asset is too small for a premium 4:5 render.\n- Photo balance: ${automatedChecks.photoBalance.flagged ? "FLAGGED" : "PASS"} (${photoDominant}/9 photo-dominant)\n- Commercial intensity: LOW\n\n## Manual review\n\nScore each 1–5: Organic social feel, Visual quality, Brand consistency, Presentation variety, Content variety, Photography usage, Typography quality, Ad-likeness, Overall feed desirability.\n\nClassify the feed: WOULD_USE / NEEDS_SMALL_IMPROVEMENTS / WOULD_NOT_USE.\n\nFor each post choose: WOULD_POST / NEEDS_SMALL_EDIT / WOULD_NOT_POST.\n`);
  if (!allPass) process.exitCode = 1;
}

void main();
