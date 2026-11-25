import { randomUUID } from "node:crypto";

import { assignAssetsToConcept } from "./asset-slots";
import {
  mediaStrategiesForConceptMix,
  buildModeCreativeBrief,
} from "./brief-builder";
import { costClassForMediaStrategy } from "./media-policy";
import { scoreContentConcept, selectWinningConcept } from "./scoring";
import { checkTemplateCompatibility } from "./template-compatibility";
import type {
  ConceptGenerationInput,
  ConceptSelectionResult,
  ConceptType,
  ContentConcept,
  MediaStrategy,
  ModeCreativeBrief,
  VisualBrief,
} from "./types";

type ConceptSeed = {
  conceptType: ConceptType;
  title: string;
  hook: string;
  angle: string;
  summary: string;
  keyMessage: string;
  supportingMessages: string[];
  callToAction: string;
  narrativeStructure: string[];
  visualDirection: string;
  mediaStrategy: MediaStrategy;
  templateFamily?: string;
  label: string;
};

function conceptSeeds(
  brief: ModeCreativeBrief,
  strategies: [MediaStrategy, MediaStrategy, MediaStrategy],
): ConceptSeed[] {
  const topic = brief.topic;
  const product = brief.productOrService ?? brief.topic;
  const cta = brief.callToAction ?? "Learn more";
  return [
    {
      conceptType: "CREATIVE",
      title: `Creative: ${topic}`.slice(0, 80),
      hook: `A closer look at ${topic}`.slice(0, 90),
      angle: "creative_direction",
      summary: `An asset-led presentation of ${product}, grounded in the supplied business evidence.`,
      keyMessage: `${product}, clearly presented`.slice(0, 120),
      supportingMessages: [
        brief.keyBenefit ?? brief.primaryBenefit ?? "Clear customer benefit",
        "Grounded in your real brand assets",
      ],
      callToAction: cta.slice(0, 40),
      narrativeStructure: ["hook", "reframe", "benefit", "cta"],
      visualDirection:
        "Distinctive supporting scene with brand colours and calm composition",
      mediaStrategy: strategies[2],
      templateFamily: "educational-tip",
      label:
        strategies[2] === "AI_GENERATED"
          ? "Creative direction"
          : "Creative direction",
    },
    {
      conceptType: "TEMPLATE_PRIMARY",
      title: `Template: ${topic}`.slice(0, 80),
      hook: `What to know about ${topic}`.slice(0, 90),
      angle: "educational_template",
      summary: `A clear educational layout using the verified details about ${product}.`,
      keyMessage: `A useful detail about ${product}`.slice(0, 120),
      supportingMessages: ["Clear education", "Low-cost reliable layout"],
      callToAction: cta.slice(0, 40),
      narrativeStructure: ["hook", "educate", "proof", "cta"],
      visualDirection: "Headline-led template with asset on the side",
      mediaStrategy: strategies[1],
      templateFamily: "bold-headline",
      label: "Template-based",
    },
    {
      conceptType: "TEMPLATE_ALTERNATIVE",
      title: `Alt template: ${topic}`.slice(0, 80),
      hook: `${product}, up close`.slice(0, 90),
      angle: "product_or_asset_spotlight",
      summary: `An asset-first spotlight using only verified information about ${product}.`,
      keyMessage: `${product}`.slice(0, 120),
      supportingMessages: ["Product-led structure", "Different layout family"],
      callToAction: cta.toLowerCase().includes("learn")
        ? "Get started"
        : "Learn more",
      narrativeStructure: ["visual", "benefit", "detail", "cta"],
      visualDirection: "Asset-forward product spotlight with brand frame",
      mediaStrategy: strategies[0],
      templateFamily: "product-spotlight",
      label: "Uses your assets",
    },
  ];
}

function visualBriefFor(
  conceptId: string,
  seed: ConceptSeed,
  brief: ModeCreativeBrief,
  assignedAssetIds: string[],
  requiresAiGeneration: boolean,
): VisualBrief {
  return {
    conceptId,
    visualIdea: seed.visualDirection,
    subject: brief.productOrService ?? brief.topic,
    composition: seed.visualDirection,
    mood: "confident and clear",
    environment: undefined,
    customerAssetIds: assignedAssetIds.length
      ? assignedAssetIds
      : brief.preferredAssetIds,
    mediaStrategy: seed.mediaStrategy,
    requiresAiGeneration,
    estimatedCost: requiresAiGeneration ? 2 : 0,
  };
}

const defaultTemplates = [
  {
    id: "tmpl-bold-headline",
    family: "bold-headline",
    supportedFormats: ["IMAGE", "CAROUSEL"],
    requiresAssets: false,
  },
  {
    id: "tmpl-product-spotlight",
    family: "product-spotlight",
    supportedFormats: ["IMAGE"],
    requiresAssets: true,
  },
  {
    id: "tmpl-educational-tip",
    family: "educational-tip",
    supportedFormats: ["IMAGE", "CAROUSEL"],
    requiresAssets: false,
  },
  {
    id: "tmpl-typography",
    family: "typography_insight",
    supportedFormats: ["IMAGE"],
    requiresAssets: false,
  },
];

/**
 * Generate inexpensive structured concepts with:
 * asset-slot assignment → template compatibility → scoring.
 * Never calls image generation APIs.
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
  const availableAssets = input.availableAssets ?? [];

  return seeds.map((seed) => {
    const id = randomUUID();
    const draft: ContentConcept = {
      id,
      generationRequestId: input.requestId,
      creativeBriefId: input.brief.id,
      conceptType: seed.conceptType,
      title: seed.title,
      hook: seed.hook,
      angle: seed.angle,
      keyMessage: seed.keyMessage,
      supportingMessages: seed.supportingMessages,
      summary: seed.summary,
      callToAction: seed.callToAction,
      narrativeStructure: seed.narrativeStructure,
      visualDirection: seed.visualDirection,
      platform: input.brief.platform,
      format: input.brief.format,
      mediaStrategy: seed.mediaStrategy,
      templateFamily: seed.templateFamily,
      creativePatternId:
        input.brief.selectedPatternId ?? input.brief.creativePattern,
      requiredAssetRoles: [],
      estimatedCostClass: costClassForMediaStrategy(seed.mediaStrategy),
      brandFitScore: 0,
      objectiveFitScore: 0,
      originalityScore: 0,
      assetFitScore: 0,
      platformFitScore: 0,
      campaignFitScore: 0,
      noveltyScore: 0,
      modeSpecificFitScore: 0,
      totalScore: 0,
      fitReasons: [],
      status: "DRAFT",
      visualBrief: visualBriefFor(id, seed, input.brief, [], false),
      createdAt: now,
    };

    // Assign roles after seed so assignment can use concept type.
    draft.requiredAssetRoles = [];
    const assignment = assignAssetsToConcept({
      concept: {
        ...draft,
        requiredAssetRoles: [],
      },
      availableAssets,
      preferredAssetIds: input.brief.preferredAssetIds,
    });
    // Re-run with roles derived inside assign when empty — assignAssetsToConcept
    // already expands defaults via requiredRolesForConcept.
    const withRoles = assignAssetsToConcept({
      concept: {
        ...draft,
        requiredAssetRoles: assignment.assignments.map(
          (item) => item.assetRole,
        ),
      },
      availableAssets,
      preferredAssetIds: input.brief.preferredAssetIds,
    });

    draft.requiredAssetRoles = withRoles.assignments.map(
      (item) => item.assetRole,
    );
    draft.assetAssignments = withRoles.assignments;
    draft.assignedAssetIds = withRoles.assignedAssetIds;
    draft.mediaStrategy = withRoles.mediaStrategy;
    draft.estimatedCostClass = costClassForMediaStrategy(
      withRoles.mediaStrategy,
    );
    draft.visualBrief = visualBriefFor(
      id,
      { ...seed, mediaStrategy: withRoles.mediaStrategy },
      input.brief,
      withRoles.assignedAssetIds,
      withRoles.requiresAiGeneration,
    );

    draft.templateCompatibility = checkTemplateCompatibility({
      concept: draft,
      templates: defaultTemplates,
    });
    const bestTemplate = draft.templateCompatibility.find(
      (item) => item.rejectionReasons.length === 0,
    );
    if (bestTemplate?.templateFamily)
      draft.templateFamily = bestTemplate.templateFamily;

    const scored = scoreContentConcept(draft, {
      mode: input.mode,
      brief: input.brief,
      recentTopics: input.recentTopics,
      recentHooks: input.recentHooks,
    });

    if (
      seed.conceptType === "CREATIVE" &&
      withRoles.mediaStrategy === "AI_GENERATED" &&
      (input.approvedAssetCount ?? 0) > 0
    ) {
      scored.totalScore = Math.max(0, scored.totalScore - 0.05);
    }

    return {
      ...draft,
      ...scored,
      status: scored.status === "REJECTED" ? "REJECTED" : "SCORED",
      fitReasons: [
        seed.label,
        ...withRoles.fallbackNotes,
        ...scored.fitReasons.filter((reason) => reason !== seed.label),
      ].slice(0, 5),
    };
  });
}

/** Generate concepts and select a single winner for rendering. */
export function generateAndSelectConcepts(
  input: ConceptGenerationInput,
): ConceptSelectionResult {
  const concepts = generateContentConcepts(input);
  const selection = selectWinningConcept(concepts);
  return {
    generationRequestId: input.requestId,
    selectedConceptId: selection.selected.id,
    rankedConceptIds: selection.rankedConceptIds,
    selectionReasons: selection.selectionReasons,
    rejectedReasonsByConcept: selection.rejectedReasonsByConcept,
    concepts,
    selected: selection.selected,
    rejected: selection.rejected,
    selectionReason: selection.selectionReason,
    selectedAt: new Date().toISOString(),
  };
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
  availableAssets?: ConceptGenerationInput["availableAssets"];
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
    brief: { ...brief, id: brief.id ?? input.requestId },
    mode: input.mode,
    conceptCount: input.conceptCount ?? 3,
    recentTopics: input.recentTopics,
    recentHooks: input.recentHooks,
    approvedAssetCount: input.approvedAssetCount,
    websiteAssetCount: input.websiteAssetCount,
    aiMediaAllowed: input.aiMediaAllowed,
    availableAssets: input.availableAssets,
  });
}
