import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import * as cheerio from "cheerio";
import sharp from "sharp";

import { renderLayeredHtmlProductionCreative } from "../lib/creatives/html-renderer/production-adapter";
import type { HtmlSocialTemplateId } from "../lib/creatives/html-renderer/types";

const root = process.cwd();
const outputRoot = path.join(
  root,
  "test/gallery/real-industry-onboarding",
);
const browserHeaders = {
  "user-agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/140 Safari/537.36 BrandForgeResearchTest/1.0",
  accept: "text/html,application/xhtml+xml,image/avif,image/webp,image/*,*/*",
};

type PostFixture = {
  headline: string;
  body: string;
  goal: "educate" | "engage" | "promote";
  evidenceUrl: string;
};

type BusinessFixture = {
  id: string;
  industry: string;
  pages: string[];
  preferredImages?: Array<{ url: string; pageUrl: string }>;
  brand: {
    name: string;
    primaryColour: string;
    accentColour: string;
    backgroundColour: string;
    foregroundColour: string;
    detectedHeadingFont?: string;
    detectedBodyFont?: string;
    visualStyle: string;
    industry: string;
  };
  posts: [PostFixture, PostFixture];
};

const businesses: BusinessFixture[] = [
  {
    id: "saas-buffer",
    industry: "SaaS",
    pages: ["https://buffer.com/", "https://buffer.com/about"],
    brand: {
      name: "Buffer",
      primaryColour: "#2C4BFF",
      accentColour: "#F3AF3D",
      backgroundColour: "#F5EFE6",
      foregroundColour: "#1F2937",
      detectedHeadingFont: "Inter",
      detectedBodyFont: "Inter",
      visualStyle: "optimistic clear friendly product",
      industry: "social media SaaS",
    },
    posts: [
      {
        headline: "Create once. Share everywhere.",
        body: "Create, organise and repurpose content for every channel from one social media workspace.",
        goal: "promote",
        evidenceUrl: "https://buffer.com/",
      },
      {
        headline: "More than a publishing queue",
        body: "Publish, create, reply to comments and learn what works — all in Buffer.",
        goal: "educate",
        evidenceUrl: "https://buffer.com/",
      },
    ],
  },
  {
    id: "restaurant-dishoom",
    industry: "Restaurant",
    pages: [
      "https://www.dishoom.com/food-drink/",
      "https://www.dishoom.com/locations/",
    ],
    brand: {
      name: "Dishoom",
      primaryColour: "#5C2528",
      accentColour: "#D1A858",
      backgroundColour: "#F0E6D3",
      foregroundColour: "#241A17",
      detectedHeadingFont: "Georgia",
      detectedBodyFont: "Arial",
      visualStyle: "vintage Bombay literary warm",
      industry: "restaurant",
    },
    posts: [
      {
        headline: "Bombay comfort food, all day",
        body: "Breakfast, lunch, afternoon chai, dinner and late-night tipples — much awaits you.",
        goal: "promote",
        evidenceUrl: "https://www.dishoom.com/food-drink/",
      },
      {
        headline: "Every café begins with a story",
        body: "Each Dishoom draws its own personality from Bombay history and culture.",
        goal: "engage",
        evidenceUrl: "https://www.dishoom.com/locations/",
      },
    ],
  },
  {
    id: "cafe-watchhouse",
    industry: "Café",
    pages: ["https://watchhouse.com/pages/about", "https://watchhouse.com/"],
    brand: {
      name: "WatchHouse",
      primaryColour: "#151515",
      accentColour: "#D95D39",
      backgroundColour: "#EEE9DF",
      foregroundColour: "#151515",
      detectedHeadingFont: "Helvetica Neue",
      detectedBodyFont: "Helvetica Neue",
      visualStyle: "modern coffee considered design minimal",
      industry: "speciality coffee café",
    },
    posts: [
      {
        headline: "Modern Coffee, since 2014",
        body: "WatchHouse began in a former 19th-century watch house on Bermondsey Street.",
        goal: "engage",
        evidenceUrl: "https://watchhouse.com/pages/about",
      },
      {
        headline: "From sample to final roast",
        body: "Every coffee is developed through tasting, profiling and refinement at the roastery.",
        goal: "educate",
        evidenceUrl: "https://watchhouse.com/pages/about",
      },
    ],
  },
  {
    id: "barber-ruffians",
    industry: "Barber",
    pages: [
      "https://ruffians.co.uk/pages/ruffians-covent-garden/1000",
      "https://ruffians.co.uk/pages/frontpage",
      "https://ruffians.co.uk/pages/about-ruffians-products",
    ],
    preferredImages: [
      {
        url: "https://ruffians.co.uk/cdn/shop/files/RuffiansCoventGarden-12_1200x.jpg?v=1757694933",
        pageUrl: "https://ruffians.co.uk/pages/ruffians-covent-garden/1000",
      },
      {
        url: "https://ruffians.co.uk/cdn/shop/files/smaller-kelp-e1572268197441_1200x.jpg?v=1648726993",
        pageUrl: "https://ruffians.co.uk/pages/about-ruffians-products",
      },
    ],
    brand: {
      name: "Ruffians",
      primaryColour: "#16324A",
      accentColour: "#C94032",
      backgroundColour: "#F2E9D7",
      foregroundColour: "#17242E",
      detectedHeadingFont: "Arial Black",
      detectedBodyFont: "Arial",
      visualStyle: "heritage barbershop confident crafted",
      industry: "barbershop",
    },
    posts: [
      {
        headline: "A cut that starts with a conversation",
        body: "Each service includes a consultation shaped around your lifestyle and hair type.",
        goal: "promote",
        evidenceUrl:
          "https://ruffians.co.uk/pages/ruffians-covent-garden/1000",
      },
      {
        headline: "Tested in the chair",
        body: "Ruffians develops its products with working barbers and trials them in its own laboratory.",
        goal: "educate",
        evidenceUrl: "https://ruffians.co.uk/pages/about-ruffians-products",
      },
    ],
  },
  {
    id: "mechanic-clickmechanic",
    industry: "Mechanic",
    pages: [
      "https://www.clickmechanic.com/",
      "https://www.clickmechanic.com/mobile-mechanics",
      "https://www.clickmechanic.com/how-it-works",
      "https://www.clickmechanic.com/blog/top-tools-that-mobile-mechanics-need/",
    ],
    brand: {
      name: "ClickMechanic",
      primaryColour: "#152D4F",
      accentColour: "#E34B45",
      backgroundColour: "#EDF3F7",
      foregroundColour: "#13243A",
      detectedHeadingFont: "Inter",
      detectedBodyFont: "Inter",
      visualStyle: "dependable practical modern service",
      industry: "mobile mechanic service",
    },
    posts: [
      {
        headline: "Car repair that comes to you",
        body: "Book a vetted mobile mechanic for your home or workplace, with an upfront fixed-price quote.",
        goal: "promote",
        evidenceUrl: "https://www.clickmechanic.com/how-it-works",
      },
      {
        headline: "Three steps. One simpler repair.",
        body: "Enter your registration and postcode. Pick a time. A mechanic comes to your chosen address.",
        goal: "educate",
        evidenceUrl: "https://www.clickmechanic.com/mobile-mechanics",
      },
    ],
  },
  {
    id: "sports-bar-sixes",
    industry: "Sports bar",
    pages: [
      "https://sixescricket.com/london-bridge",
      "https://sixescricket.com/food-and-drink",
    ],
    brand: {
      name: "Sixes Social Cricket",
      primaryColour: "#102D3C",
      accentColour: "#F1C93B",
      backgroundColour: "#F6F0DE",
      foregroundColour: "#10242E",
      detectedHeadingFont: "Arial Black",
      detectedBodyFont: "Arial",
      visualStyle: "energetic social sport playful",
      industry: "sports bar and activity venue",
    },
    posts: [
      {
        headline: "Cricket. Food. Drinks. Good times.",
        body: "London Bridge brings cricket simulators, batting cages and a full central bar under one roof.",
        goal: "promote",
        evidenceUrl: "https://sixescricket.com/london-bridge",
      },
      {
        headline: "No experience needed",
        body: "Party Cricket is built for connection and play, whether you are a regular or picking up a bat for the first time.",
        goal: "engage",
        evidenceUrl: "https://sixescricket.com/london-bridge",
      },
    ],
  },
  {
    id: "gym-gymbox",
    industry: "Gym",
    pages: ["https://gymbox.com/about/", "https://gymbox.com/facilities/classes/"],
    brand: {
      name: "Gymbox",
      primaryColour: "#111111",
      accentColour: "#EE3D8F",
      backgroundColour: "#F1EFEB",
      foregroundColour: "#111111",
      detectedHeadingFont: "Arial Black",
      detectedBodyFont: "Arial",
      visualStyle: "nightclub energetic irreverent bold",
      industry: "gym and fitness classes",
    },
    posts: [
      {
        headline: "Serious training. Never boring.",
        body: "World-class free weights, boxing rings, combat cages, live DJs and creative classes across London.",
        goal: "promote",
        evidenceUrl: "https://gymbox.com/about/",
      },
      {
        headline: "Seven ways to move",
        body: "Aerial, fight, ride, rhythm, strength, sweat and holistic classes are included with membership.",
        goal: "educate",
        evidenceUrl: "https://gymbox.com/facilities/classes/",
      },
    ],
  },
];

async function fetchResponse(url: string) {
  const response = await fetch(url, {
    headers: browserHeaders,
    redirect: "follow",
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
  return response;
}

async function readWithLimit(response: Response, maximumBytes: number) {
  if (!response.body) return Buffer.from(await response.arrayBuffer());
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maximumBytes)
        throw new Error(`Remote asset exceeds ${maximumBytes} bytes.`);
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks, total);
}

function imageCandidates(html: string, pageUrl: string) {
  const $ = cheerio.load(html);
  const values: string[] = [];
  // Prefer imagery embedded in the page over generic OpenGraph share cards.
  $("img").each((_, element) => {
    for (const attribute of ["src", "data-src", "data-lazy-src"]) {
      const value = $(element).attr(attribute);
      if (value) values.push(value);
    }
    const srcset =
      $(element).attr("srcset") ?? $(element).attr("data-srcset") ?? "";
    const largest = srcset
      .split(",")
      .map((entry) => entry.trim().split(/\s+/)[0])
      .filter(Boolean)
      .at(-1);
    if (largest) values.push(largest);
  });
  for (const selector of [
    'meta[property="og:image"]',
    'meta[property="og:image:secure_url"]',
    'meta[name="twitter:image"]',
  ])
    $(selector).each((_, element) => {
      const value = $(element).attr("content");
      if (value) values.push(value);
    });
  const cssUrls = [...html.matchAll(/url\(["']?([^"')]+)["']?\)/gi)].map(
    (match) => match[1],
  );
  values.push(...cssUrls);
  return [...new Set(values)]
    .map((value) => {
      try {
        return new URL(value, pageUrl).toString();
      } catch {
        return "";
      }
    })
    .filter(
      (value) =>
        value.startsWith("http") &&
        !/(?:logo|favicon|icon|sprite|avatar|payment|flag|hiring|career|vacancy|\.svg(?:\?|$))/i.test(
          value,
        ),
    );
}

function canonicalAssetKey(value: string) {
  const url = new URL(value);
  const nestedImageUrl = url.searchParams.get("url");
  if (nestedImageUrl?.startsWith("http"))
    return canonicalAssetKey(nestedImageUrl);
  const pathname = decodeURIComponent(url.pathname).toLowerCase();
  if (url.hostname.includes("cloudinary.com"))
    return `${url.hostname}/${pathname.split("/").at(-1)}`;
  return `${url.hostname}${pathname}`
    .replace(/[-_]\d+x\d+(?=\.[a-z0-9]+$)/i, "")
    .replace(/[-_]\d+w(?=\.[a-z0-9]+$)/i, "");
}

async function collectApprovedWebsiteImages(fixture: BusinessFixture) {
  const candidates: Array<{ url: string; pageUrl: string }> = [
    ...(fixture.preferredImages ?? []),
  ];
  const pageResults = [];
  for (const pageUrl of fixture.pages) {
    try {
      const response = await fetchResponse(pageUrl);
      const html = await response.text();
      const pageCandidates = imageCandidates(html, response.url);
      candidates.push(
        ...pageCandidates.map((url) => ({ url, pageUrl: response.url })),
      );
      pageResults.push({
        requestedUrl: pageUrl,
        resolvedUrl: response.url,
        status: response.status,
        imageCandidates: pageCandidates.length,
      });
    } catch (error) {
      pageResults.push({
        requestedUrl: pageUrl,
        error: error instanceof Error ? error.message : String(error),
        imageCandidates: 0,
      });
    }
  }

  const approved: Array<{
    bytes: Buffer;
    sourceUrl: string;
    pageUrl: string;
    width: number;
    height: number;
    sha256: string;
  }> = [];
  const seenHashes = new Set<string>();
  const seenCanonicalAssets = new Set<string>();
  for (const candidate of candidates) {
    if (approved.length >= 2) break;
    try {
      const canonicalKey = canonicalAssetKey(candidate.url);
      if (seenCanonicalAssets.has(canonicalKey)) continue;
      const response = await fetchResponse(candidate.url);
      const contentType = response.headers.get("content-type") ?? "";
      if (!contentType.toLowerCase().startsWith("image/")) continue;
      const contentLength = Number(response.headers.get("content-length") ?? 0);
      if (contentLength > 14_000_000) continue;
      const raw = await readWithLimit(response, 14_000_000);
      if (raw.length < 25_000 || raw.length > 14_000_000) continue;
      const source = sharp(raw, {
        failOn: "warning",
        limitInputPixels: 40_000_000,
      });
      const metadata = await source.metadata();
      if (
        !metadata.width ||
        !metadata.height ||
        metadata.width < 480 ||
        metadata.height < 360
      )
        continue;
      const normalized = await sharp(raw, {
        failOn: "warning",
        limitInputPixels: 40_000_000,
      })
        .rotate()
        .resize({ width: 1350, height: 1350, fit: "inside", withoutEnlargement: true })
        .jpeg({ quality: 90, mozjpeg: true })
        .toBuffer();
      const normalizedMetadata = await sharp(normalized).metadata();
      const sha256 = createHash("sha256").update(normalized).digest("hex");
      if (seenHashes.has(sha256)) continue;
      seenHashes.add(sha256);
      seenCanonicalAssets.add(canonicalKey);
      approved.push({
        bytes: normalized,
        sourceUrl: candidate.url,
        pageUrl: candidate.pageUrl,
        width: normalizedMetadata.width!,
        height: normalizedMetadata.height!,
        sha256,
      });
    } catch {
      // The onboarding scanner similarly skips inaccessible or invalid assets.
    }
  }
  if (approved.length < 2)
    throw new Error(
      `${fixture.brand.name}: only ${approved.length} usable website image(s) found from ${candidates.length} candidates.`,
    );
  return { approved, pageResults, candidateCount: candidates.length };
}

function htmlEscape(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

async function main() {
  await mkdir(outputRoot, { recursive: true });
  const report: Array<Record<string, unknown>> = [];
  const renderPaths: string[] = [];

  for (const fixture of businesses) {
    console.log(`[research] ${fixture.industry}: ${fixture.brand.name}`);
    const businessDir = path.join(outputRoot, fixture.id);
    await mkdir(businessDir, { recursive: true });
    const research = await collectApprovedWebsiteImages(fixture);
    console.log(
      `[assets] ${fixture.brand.name}: ${research.approved.length} approved from ${research.candidateCount} candidates`,
    );
    for (const [index, image] of research.approved.entries())
      await writeFile(path.join(businessDir, `source-${index + 1}.jpg`), image.bytes);

    const recentTemplateIds: HtmlSocialTemplateId[] = [];
    const posts = [];
    for (const [index, post] of fixture.posts.entries()) {
      const image = research.approved[index];
      const startedAt = Date.now();
      const rendered = await renderLayeredHtmlProductionCreative({
        sourceImage: image.bytes,
        headline: post.headline,
        supportingCopy: post.body,
        contentGoal: post.goal,
        creativeFormat: "asset_led",
        brand: fixture.brand,
        recentTemplateIds,
      });
      recentTemplateIds.push(rendered.metadata.templateId);
      const filename = `post-${index + 1}.png`;
      const outputPath = path.join(businessDir, filename);
      await writeFile(outputPath, rendered.bytes);
      renderPaths.push(outputPath);
      const qa = rendered.metadata.qa;
      const passed = Boolean(
        qa?.heroLoaded &&
          qa.criticalElementsWithinCanvas &&
          qa.textElementsWithinCanvas &&
          qa.readableTypography &&
          !qa.contentOverflow &&
          qa.browserErrors.length === 0,
      );
      if (!passed) throw new Error(`${fixture.brand.name} post ${index + 1}: QA failed.`);
      console.log(
        `[render] ${fixture.brand.name} post ${index + 1}: ${rendered.metadata.templateId} PASS`,
      );
      posts.push({
        file: filename,
        headline: post.headline,
        body: post.body,
        contentGoal: post.goal,
        evidenceUrl: post.evidenceUrl,
        asset: {
          file: `source-${index + 1}.jpg`,
          sourceUrl: image.sourceUrl,
          discoveredOn: image.pageUrl,
          dimensions: `${image.width}x${image.height}`,
          sha256: image.sha256,
        },
        renderer: "INTERNAL_HTML_CSS",
        aiGenerated: false,
        paidCalls: 0,
        templateId: rendered.metadata.templateId,
        presentationReason: rendered.metadata.presentationReason,
        fallbackApplied: rendered.metadata.fallbackApplied,
        renderTimeMs: Date.now() - startedAt,
        qa,
        result: "PASS",
      });
    }
    report.push({
      id: fixture.id,
      industry: fixture.industry,
      business: fixture.brand.name,
      researchPages: research.pageResults,
      discoveredImageCandidates: research.candidateCount,
      approvedImages: research.approved.length,
      posts,
    });
    (globalThis as typeof globalThis & { gc?: () => void }).gc?.();
  }

  const thumbWidth = 324;
  const thumbHeight = 405;
  const gutter = 18;
  const labelWidth = 210;
  const rowHeight = thumbHeight + gutter;
  const sheetWidth = labelWidth + thumbWidth * 2 + gutter * 3;
  const sheetHeight = rowHeight * businesses.length + gutter;
  const composites: Array<{ input: Buffer; left: number; top: number }> = [];
  for (const [businessIndex, fixture] of businesses.entries()) {
    const top = gutter + businessIndex * rowHeight;
    const label = Buffer.from(
      `<svg width="${labelWidth}" height="${thumbHeight}"><rect width="100%" height="100%" fill="#171717"/><text x="18" y="46" fill="#fff" font-family="Arial" font-size="23" font-weight="700">${htmlEscape(fixture.industry)}</text><text x="18" y="80" fill="#bbb" font-family="Arial" font-size="16">${htmlEscape(fixture.brand.name)}</text></svg>`,
    );
    composites.push({ input: label, left: gutter, top });
    for (let postIndex = 0; postIndex < 2; postIndex += 1) {
      const thumb = await sharp(renderPaths[businessIndex * 2 + postIndex])
        .resize(thumbWidth, thumbHeight, { fit: "cover" })
        .png()
        .toBuffer();
      composites.push({
        input: thumb,
        left: labelWidth + gutter * 2 + postIndex * (thumbWidth + gutter),
        top,
      });
    }
  }
  await sharp({
    create: {
      width: sheetWidth,
      height: sheetHeight,
      channels: 3,
      background: "#E9E5DE",
    },
  })
    .composite(composites)
    .png()
    .toFile(path.join(outputRoot, "contact-sheet.png"));

  await writeFile(
    path.join(outputRoot, "report.json"),
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        testType: "REAL_PUBLIC_WEBSITE_ONBOARDING_SIMULATION",
        usage: "INTERNAL_TEST_ONLY_NOT_FOR_PUBLICATION",
        totalBusinesses: businesses.length,
        totalPosts: businesses.length * 2,
        paidCalls: 0,
        aiImageGenerations: 0,
        businesses: report,
      },
      null,
      2,
    ),
  );
  const cards = businesses
    .map(
      (fixture) => `<section><h2>${htmlEscape(fixture.industry)} — ${htmlEscape(fixture.brand.name)}</h2><div><img src="${fixture.id}/post-1.png"><img src="${fixture.id}/post-2.png"></div></section>`,
    )
    .join("\n");
  await writeFile(
    path.join(outputRoot, "index.html"),
    `<!doctype html><html><head><meta charset="utf-8"><title>BrandForge real-industry onboarding test</title><style>body{font-family:Arial,sans-serif;background:#eeeae3;color:#181818;margin:0;padding:36px}header,section{max-width:980px;margin:0 auto 44px}h1{font-size:38px;margin-bottom:8px}p{color:#555}h2{font-size:22px}section div{display:grid;grid-template-columns:1fr 1fr;gap:18px}img{width:100%;display:block;border-radius:14px;box-shadow:0 10px 30px #0002}@media(max-width:700px){section div{grid-template-columns:1fr}}</style></head><body><header><h1>Real-industry onboarding simulation</h1><p>Seven public businesses · two posts each · real website imagery · internal renderer · zero paid or AI image calls.</p></header>${cards}</body></html>`,
  );
  console.log(
    JSON.stringify(
      {
        outputRoot,
        businesses: businesses.length,
        posts: businesses.length * 2,
        paidCalls: 0,
        aiImageGenerations: 0,
      },
      null,
      2,
    ),
  );
}

try {
  await main();
} catch (error) {
  console.error(
    `[failed] ${error instanceof Error ? error.stack ?? error.message : String(error)}`,
  );
  process.exitCode = 1;
}
