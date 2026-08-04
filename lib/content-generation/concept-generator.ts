import { randomUUID } from "node:crypto";

import { mediaStrategiesForConceptMix, buildModeCreativeBrief } from "./brief-builder";
import { costClassForMediaStrategy } from "./media-policy";
import { scoreContentConcept, selectWinningConcept } from "./scoring";
import type {
  ConceptGenerationInput,
  ConceptSelectionResult,
  ContentConcept,
  MediaStrategy,
  ModeCreativeBrief,
  VisualBrief,
} from "./types";

type ConceptSeed = {
  title: string;
  hook: string;
  angle: string;
  summary: string;
  callToAction: string;
  mediaStrategy: MediaStrategy;
  templateFamily?: string;
  label: string;
};

function conceptSeeds(
  brief: ModeCreativeBrief,
  strategies: [MediaStrategy, MediaStrategy, MediaStrategy],
): ConceptSeed[] {
  const topic = brief.topic;
  const product = brief.productOrService ?? "your offer";
  const cta = brief.callToAction ?? "Learn more";
  return [
    {
      title: `Asset-led: ${topic}`.slice(0, 80),
      hook: `See how ${product} helps today`.slice(0, 90),
      angle: "product_or_asset_spotlight",
      summary: `Lead with a real brand asset and a concrete benefit of ${product}.`,
      callToAction: cta.slice(0, 40),
      mediaStrategy: strategies[0],
      templateFamily: "product-spotlight",
      label: "Uses your assets",
    },
    {
      title: `Template: ${topic}`.slice(0, 80),
      hook: `What most people miss about ${topic}`.slice(0, 90),
      angle: "educational_template",
      summary: `A reliable template layout that educates and points to ${product}.`,
      callToAction: cta.slice(0, 40),
      mediaStrategy: strategies[1],
      templateFamily: "bold-headline",
      label: "Template-based",
    },
    {
      title: `Creative: ${topic}`.slice(0, 80),
      hook: `A fresher way to think about ${topic}`.slice(0, 90),
      angle: "creative_alternative",
      summary: `A more distinctive angle on ${product} with a stronger visual idea.`,
      callToAction: cta.slice(0, 40),
      mediaStrategy: strategies[2],
      templateFamily: "educational-tip",
      label: strategies[2] === "AI_GENERATED" ? "Creative option" : "Alternative",
    },
  ];
}

function visualBriefFor(
  conceptId: string,
  seed: ConceptSeed,
  brief: ModeCreativeBrief,
): VisualBrief {
  const requiresAiGeneration = seed.mediaStrategy === "AI_GENERATED";
  return {
    conceptId,
    visualIdea: seed.summary,
    subject: brief.productOrService ?? brief.topic,
    composition:
      seed.angle === "educational_template"
        ? "Headline-led layout with calm negative space"
        : seed.angle === "product_or_asset_spotlight"
          ? "Asset on the right, message on the left"
          : "Distinctive supporting scene with brand colours",
    mood: "confident and clear",
    environment: undefined,
    customerAssetIds: brief.preferredAssetIds,
    mediaStrategy: seed.mediaStrategy,
    requiresAiGeneration,
    estimatedCost: requiresAiGeneration ? 2 : 0,
  };
}

/**
 * Generate inexpensive structured concepts. Never calls image generation APIs.
 */
export function generateContentConcepts(
  input: ConceptGenerationInput,
): ContentConcept[] {
  const strategies = mediaStrategiesForConceptMix(
    input.brief.allowedMediaStrategies,
  );
  const seeds = conceptSeeds(input.brief, strategies).slice(
    0,
    Math.max(1, input.conceptCount),
  );
  const now = new Date().toISOString();

  return seeds.map((seed) => {
    const id = randomUUID();
    const base = {
      id,
      generationRequestId: input.requestId,
      title: seed.title,
      hook: seed.hook,
      angle: seed.angle,
      summary: seed.summary,
      callToAction: seed.callToAction,
      platform: input.brief.platform,
      format: input.brief.format,
      mediaStrategy: seed.mediaStrategy,
      templateFamily: seed.templateFamily,
      creativePatternId: input.brief.creativePattern,
      requiredAssetRoles:
        seed.mediaStrategy === "CUSTOMER_ASSET" ||
        seed.mediaStrategy === "WEBSITE_ASSET"
          ? ["preferred_asset"]
          : [],
      estimatedCostClass: costClassForMediaStrategy(seed.mediaStrategy),
      visualBrief: visualBriefFor(id, seed, input.brief),
      createdAt: now,
    };
    const scored = scoreContentConcept(base, {
      mode: input.mode,
      brief: input.brief,
      recentTopics: input.recentTopics,
      recentHooks: input.recentHooks,
    });
    // Penalise AI concepts when assets are abundant.
    if (
      seed.mediaStrategy === "AI_GENERATED" &&
      (input.approvedAssetCount ?? 0) > 0
    ) {
      scored.totalScore = Math.max(0, scored.totalScore - 0.08);
    }
    return {
      ...base,
      ...scored,
      fitReasons: [
        seed.label,
        ...scored.fitReasons.filter((reason) => reason !== seed.label),
      ].slice(0, 4),
    };
  });
}

/** Generate concepts and select a single winner for rendering. */
export function generateAndSelectConcepts(
  input: ConceptGenerationInput,
): ConceptSelectionResult {
  const concepts = generateContentConcepts(input);
  const { selected, rejected, selectionReason } =
    selectWinningConcept(concepts);
  return { concepts, selected, rejected, selectionReason };
}

export function buildBriefAndSelectConcepts(input: {
  requestId: string;
  mode: ConceptGenerationInput["mode"];
  brandId: string;
  platform?: string;
  format?: string;
  objective?: string;
  prompt?: string;
  audience?: string | null;
  productOrService?: string | null;
  preferredAssetIds?: string[];
  approvedAssetCount?: number;
  websiteAssetCount?: number;
  aiMediaAllowed?: boolean;
  conceptCount?: number;
  recentTopics?: string[];
  recentHooks?: string[];
  campaignContext?: ModeCreativeBrief["campaignContext"];
}): ConceptSelectionResult {
  const brief = buildModeCreativeBrief({
    brandId: input.brandId,
    mode: input.mode,
    platform: input.platform,
    format: input.format,
    objective: input.objective,
    prompt: input.prompt,
    audience: input.audience,
    productOrService: input.productOrService,
    preferredAssetIds: input.preferredAssetIds,
    approvedAssetCount: input.approvedAssetCount,
    websiteAssetCount: input.websiteAssetCount,
    aiMediaAllowed: input.aiMediaAllowed,
    campaignContext: input.campaignContext,
  });
  return generateAndSelectConcepts({
    requestId: input.requestId,
    brief,
    mode: input.mode,
    conceptCount: input.conceptCount ?? 3,
    recentTopics: input.recentTopics,
    recentHooks: input.recentHooks,
    approvedAssetCount: input.approvedAssetCount,
    websiteAssetCount: input.websiteAssetCount,
    aiMediaAllowed: input.aiMediaAllowed,
  });
}
