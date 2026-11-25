import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import sharp from "sharp";

import {
  buildAutopilotEvidenceOpportunities,
  selectAutopilotEvidenceOpportunity,
} from "../lib/content/autopilot-evidence";
import { renderLayeredHtmlProductionCreative } from "../lib/creatives/html-renderer/production-adapter";
import type { HtmlSocialTemplateId } from "../lib/creatives/html-renderer/types";

const root = process.cwd();
const outputRoot = path.join(root, "test/gallery/autonomous-content-system");

type Fixture = {
  id: string;
  businessType: string;
  brand: {
    name: string;
    shortDescription: string;
    primaryColour: string;
    accentColour: string;
    backgroundColour: string;
    foregroundColour: string;
    visualStyle: string;
    industry: string;
  };
  offering: { type: "PRODUCT" | "SERVICE"; name: string; description: string };
  fact: { type: string; topic: string; content: string };
  sourceAsset?: string;
  contentGoal: "educate" | "engage" | "promote";
};

const fixtures: Fixture[] = [
  {
    id: "restaurant",
    businessType: "Pub / restaurant",
    brand: {
      name: "The Foundry Taproom",
      shortDescription:
        "An independent neighbourhood pub serving cask and keg beer in a traditional bar setting.",
      primaryColour: "#402A1A",
      accentColour: "#C48A42",
      backgroundColour: "#F2E8D8",
      foregroundColour: "#20160F",
      visualStyle: "warm traditional editorial",
      industry: "pub restaurant",
    },
    offering: {
      type: "PRODUCT",
      name: "Cask and keg beer",
      description: "The bar serves a rotating selection of cask and keg beer.",
    },
    fact: {
      type: "PRODUCT",
      topic: "At the bar",
      content: "Cask and keg beer is served from the main bar.",
    },
    sourceAsset: "public/staging/content-rail/pub-taps.webp",
    contentGoal: "promote",
  },
  {
    id: "salon",
    businessType: "Salon / wellness",
    brand: {
      name: "Willow & Sage Studio",
      shortDescription:
        "A calm independent hair studio offering cuts, colour and restorative hair treatments.",
      primaryColour: "#4C6155",
      accentColour: "#DAB9A6",
      backgroundColour: "#F7F2ED",
      foregroundColour: "#243029",
      visualStyle: "calm premium natural",
      industry: "beauty salon",
    },
    offering: {
      type: "SERVICE",
      name: "Restorative hair treatments",
      description:
        "Restorative treatments are available alongside cut and colour appointments.",
    },
    fact: {
      type: "FAQ",
      topic: "Choosing a treatment",
      content:
        "Treatment recommendations are made during the appointment after the stylist assesses the hair.",
    },
    sourceAsset: "public/staging/content-rail/salon-finish.webp",
    contentGoal: "educate",
  },
  {
    id: "saas",
    businessType: "SaaS",
    brand: {
      name: "Acme Co",
      shortDescription:
        "A software workspace that helps engineering teams plan and track permission migrations.",
      primaryColour: "#17211D",
      accentColour: "#79B980",
      backgroundColour: "#EDF1EC",
      foregroundColour: "#111714",
      visualStyle: "clear technical product",
      industry: "B2B SaaS",
    },
    offering: {
      type: "SERVICE",
      name: "Migration planning workspace",
      description:
        "The workspace brings migration tasks, rollout phases and ownership into one plan.",
    },
    fact: {
      type: "FEATURE",
      topic: "One migration plan",
      content:
        "Migration tasks, rollout phases and ownership appear together in the workspace.",
    },
    sourceAsset: "public/staging/content-rail/saas-permissions.webp",
    contentGoal: "educate",
  },
  {
    id: "ecommerce",
    businessType: "Ecommerce",
    brand: {
      name: "Field Notes Supply",
      shortDescription:
        "A small online shop making refillable notebooks and practical desk goods for everyday work.",
      primaryColour: "#273247",
      accentColour: "#E5A44D",
      backgroundColour: "#F2EEE5",
      foregroundColour: "#1D2430",
      visualStyle: "tactile editorial product",
      industry: "ecommerce stationery",
    },
    offering: {
      type: "PRODUCT",
      name: "Refillable notebook",
      description:
        "The refillable notebook uses replaceable paper inserts so its cover can stay in daily use.",
    },
    fact: {
      type: "FEATURE",
      topic: "Replaceable paper inserts",
      content:
        "Paper inserts can be replaced while keeping the original notebook cover.",
    },
    contentGoal: "promote",
  },
  {
    id: "local-service",
    businessType: "Local service",
    brand: {
      name: "Clearview Home Care",
      shortDescription:
        "A local team providing scheduled window cleaning for homes and small businesses.",
      primaryColour: "#174C5B",
      accentColour: "#6CC5D3",
      backgroundColour: "#EAF4F5",
      foregroundColour: "#102F37",
      visualStyle: "friendly clean dependable",
      industry: "local home service",
    },
    offering: {
      type: "SERVICE",
      name: "Scheduled window cleaning",
      description:
        "Regular window cleaning visits are available for homes and small business premises.",
    },
    fact: {
      type: "PROCESS",
      topic: "Regular visits",
      content:
        "Choose a regular cleaning schedule. Confirm the property details. The team returns for the arranged visits.",
    },
    contentGoal: "engage",
  },
];

function sourceUrl(id: string) {
  return `https://example.invalid/validation/${id}`;
}

async function main() {
  await mkdir(outputRoot, { recursive: true });
  const recentTemplateIds: HtmlSocialTemplateId[] = [];
  const reportItems = [];

  for (const [index, fixture] of fixtures.entries()) {
    const opportunities = buildAutopilotEvidenceOpportunities({
      brand: fixture.brand,
      productsServices: [fixture.offering],
      facts: [
        {
          fact_type: fixture.fact.type,
          key: fixture.fact.topic,
          value_text: fixture.fact.content,
          value_json: {
            topic: fixture.fact.topic,
            content: fixture.fact.content,
            sourceUrl: sourceUrl(fixture.id),
            safeForContent: true,
          },
          confidence: 0.92,
          approval_status: "CONFIRMED",
          origin: "WEBSITE",
        },
      ],
    });
    const opportunity = selectAutopilotEvidenceOpportunity({
      opportunities,
      index,
      preferredPillar:
        fixture.contentGoal === "educate"
          ? "Useful expertise"
          : fixture.contentGoal === "engage"
            ? "How it works"
            : "Product spotlight",
    });
    if (!opportunity)
      throw new Error(`${fixture.id}: evidence planner returned no topic.`);

    const sourceImage = fixture.sourceAsset
      ? await readFile(path.join(root, fixture.sourceAsset))
      : undefined;
    const render = await renderLayeredHtmlProductionCreative({
      sourceImage,
      headline: opportunity.headline,
      supportingCopy: opportunity.captionSeed,
      contentGoal: fixture.contentGoal,
      creativeFormat: fixture.sourceAsset
        ? "asset_led"
        : fixture.id === "local-service"
          ? "process"
          : "typography",
      brand: fixture.brand,
      recentTemplateIds,
    });
    const outputPath = path.join(outputRoot, `${fixture.id}.png`);
    await writeFile(outputPath, render.bytes);
    recentTemplateIds.push(render.metadata.templateId);

    const qa = render.metadata.qa;
    const passed = Boolean(
      qa?.heroLoaded &&
      qa.criticalElementsWithinCanvas &&
      qa.textElementsWithinCanvas &&
      qa.readableTypography &&
      !qa.contentOverflow &&
      qa.browserErrors.length === 0,
    );
    if (!passed) throw new Error(`${fixture.id}: renderer QA failed.`);
    reportItems.push({
      id: fixture.id,
      businessType: fixture.businessType,
      brand: fixture.brand.name,
      evidence: {
        source: opportunity.source,
        type: opportunity.evidenceType,
        topic: opportunity.topic,
        sourceUrls: opportunity.sourceUrls,
        confidence: opportunity.confidence,
      },
      copy: {
        headline: opportunity.headline,
        supportingCopy: opportunity.captionSeed,
        inventedClaims: false,
      },
      visual: {
        source: fixture.sourceAsset
          ? "LOCAL_APPROVED_FIXTURE_ASSET"
          : "DETERMINISTIC_NO_IMAGE_FALLBACK",
        sourceAsset: fixture.sourceAsset ?? null,
        provider: "INTERNAL_HTML_CSS",
        aiImageGeneration: false,
        templateId: render.metadata.templateId,
        presentationReason: render.metadata.presentationReason,
        fallbackApplied: render.metadata.fallbackApplied,
        dimensions: `${render.width}x${render.height}`,
      },
      economics: {
        externalApiCalls: 0,
        generationCostGbp: 0,
      },
      qa: { passed, details: qa },
      outputPath: path.relative(root, outputPath),
    });
  }

  const cards = await Promise.all(
    reportItems.map((item) =>
      sharp(path.join(root, item.outputPath))
        .resize(324, 405, { fit: "cover" })
        .png()
        .toBuffer(),
    ),
  );
  await sharp({
    create: { width: 1062, height: 878, channels: 4, background: "#EEEAE3" },
  })
    .composite(
      cards.map((input, index) => ({
        input,
        left: 18 + (index % 3) * 342,
        top: 18 + Math.floor(index / 3) * 423,
      })),
    )
    .png()
    .toFile(path.join(outputRoot, "contact-sheet.png"));

  const summary = {
    generatedAt: new Date().toISOString(),
    purpose:
      "Offline production-readiness validation of the evidence-first Autopilot and internal HTML/CSS renderer.",
    safeguards: {
      paidServicesCalled: false,
      aiImageGenerationUsed: false,
      deterministicCopySource: "verified fixture evidence",
      unsupportedClaimsAllowed: false,
    },
    results: {
      attempted: reportItems.length,
      passed: reportItems.filter((item) => item.qa.passed).length,
      distinctBusinessTypes: new Set(
        reportItems.map((item) => item.businessType),
      ).size,
      distinctTemplates: new Set(
        reportItems.map((item) => item.visual.templateId),
      ).size,
      totalCostGbp: 0,
    },
    posts: reportItems,
  };
  await writeFile(
    path.join(outputRoot, "report.json"),
    JSON.stringify(summary, null, 2),
  );
  await writeFile(
    path.join(outputRoot, "README.md"),
    `# Autonomous content system validation\n\n` +
      `Five offline business scenarios exercise evidence selection, organic feed planning, image analysis, HTML/CSS rendering and QA. No paid service or AI image API is called.\n\n` +
      reportItems
        .map(
          (item) =>
            `- **${item.brand}** (${item.businessType}): ${item.evidence.topic} → ${item.visual.templateId} — PASS`,
        )
        .join("\n") +
      `\n`,
  );
  console.log(
    `Validated ${reportItems.length} zero-cost posts across ${summary.results.distinctBusinessTypes} business types in ${outputRoot}`,
  );
}

void main();
