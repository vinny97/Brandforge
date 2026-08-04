import { randomUUID } from "node:crypto";

import {
  buildBriefAndSelectConcepts,
  generateContentConcepts,
} from "../concept-generator";
import { shouldGenerateAiMedia } from "../media-policy";
import type {
  ConceptSelectionResult,
  ContentConcept,
  ContentGenerationRequest,
  ModeCreativeBrief,
} from "../types";
import { buildModeCreativeBrief } from "../brief-builder";

export type ManualGenerationOptions = {
  workspaceId: string;
  brandId: string;
  userId: string;
  prompt: string;
  platform?: string;
  format?: string;
  productOrService?: string;
  preferredAssetIds?: string[];
  approvedAssetCount?: number;
  websiteAssetCount?: number;
  aiMediaAllowed?: boolean;
  /** When true, generate three ranked concepts without rendering all. */
  compareThreeConcepts?: boolean;
  recentTopics?: string[];
  recentHooks?: string[];
};

export type ManualGenerationPlan = {
  request: ContentGenerationRequest;
  brief: ModeCreativeBrief;
  concepts: ContentConcept[];
  selected?: ContentConcept;
  selectionReason?: string;
  /** Only the selected concept may request AI media. */
  deferredAiMedia: boolean;
};

/**
 * Manual Create strategy:
 * - default: 1 concept, 1 render
 * - optional Compare 3: 3 lightweight concepts, render winner only
 * - AI media deferred until concept selection
 */
export function planManualGeneration(
  input: ManualGenerationOptions,
): ManualGenerationPlan {
  const now = new Date().toISOString();
  const requestId = randomUUID();
  const conceptCount = input.compareThreeConcepts ? 3 : 1;
  const request: ContentGenerationRequest = {
    id: requestId,
    workspaceId: input.workspaceId,
    brandId: input.brandId,
    mode: "MANUAL",
    platform: input.platform ?? "INSTAGRAM",
    format: input.format ?? "IMAGE",
    objective: undefined,
    prompt: input.prompt,
    productId: undefined,
    requestedConceptCount: conceptCount,
    requestedRenderCount: 1,
    approvalRequired: true,
    status: "GENERATING_CONCEPTS",
    createdAt: now,
    updatedAt: now,
  };

  const brief = buildModeCreativeBrief({
    brandId: input.brandId,
    mode: "MANUAL",
    platform: request.platform,
    format: request.format,
    prompt: input.prompt,
    productOrService: input.productOrService,
    preferredAssetIds: input.preferredAssetIds,
    approvedAssetCount: input.approvedAssetCount,
    websiteAssetCount: input.websiteAssetCount,
    aiMediaAllowed: input.aiMediaAllowed,
  });

  if (input.compareThreeConcepts) {
    const selection = buildBriefAndSelectConcepts({
      requestId,
      mode: "MANUAL",
      brandId: input.brandId,
      platform: request.platform,
      format: request.format,
      prompt: input.prompt,
      productOrService: input.productOrService,
      preferredAssetIds: input.preferredAssetIds,
      approvedAssetCount: input.approvedAssetCount,
      websiteAssetCount: input.websiteAssetCount,
      aiMediaAllowed: input.aiMediaAllowed,
      conceptCount: 3,
      recentTopics: input.recentTopics,
      recentHooks: input.recentHooks,
    });
    return {
      request: { ...request, status: "SCORING_CONCEPTS" },
      brief,
      concepts: [
        selection.selected,
        ...selection.rejected.map((concept) => ({
          ...concept,
          status: "RANKED" as const,
        })),
      ].sort((left, right) => right.totalScore - left.totalScore),
      selected: selection.selected,
      selectionReason: selection.selectionReason,
      deferredAiMedia: true,
    };
  }

  const single = generateContentConcepts({
    requestId,
    brief,
    mode: "MANUAL",
    conceptCount: 1,
    recentTopics: input.recentTopics,
    recentHooks: input.recentHooks,
    approvedAssetCount: input.approvedAssetCount,
    websiteAssetCount: input.websiteAssetCount,
    aiMediaAllowed: input.aiMediaAllowed,
  })[0]!;

  return {
    request: { ...request, status: "READY" },
    brief,
    concepts: [{ ...single, status: "SELECTED" }],
    selected: { ...single, status: "SELECTED" },
    selectionReason: "Recommended single concept for a fast manual create.",
    deferredAiMedia: true,
  };
}

export function manualAiMediaGate(input: {
  selected: ContentConcept;
  customerConfirmedSelection: boolean;
  aiMediaAllowed: boolean;
  creditsAvailable: boolean;
}) {
  return shouldGenerateAiMedia({
    mediaStrategy: input.selected.mediaStrategy,
    conceptSelected: true,
    customerSelected: input.customerConfirmedSelection,
    aiMediaAllowed: input.aiMediaAllowed,
    creditsAvailable: input.creditsAvailable,
  });
}

export function toCustomerConceptCards(result: ConceptSelectionResult | ManualGenerationPlan) {
  const concepts =
    "concepts" in result && Array.isArray(result.concepts)
      ? result.concepts
      : [];
  return concepts.map((concept, index) => ({
    id: concept.id,
    title: concept.title,
    hook: concept.hook,
    angle: concept.angle,
    summary: concept.summary,
    format: concept.format,
    mediaStrategy: concept.mediaStrategy,
    estimatedCostClass: concept.estimatedCostClass,
    fitReasons: concept.fitReasons,
    recommended: index === 0 || concept.status === "SELECTED",
    requiresAiGeneration: concept.visualBrief.requiresAiGeneration,
  }));
}
